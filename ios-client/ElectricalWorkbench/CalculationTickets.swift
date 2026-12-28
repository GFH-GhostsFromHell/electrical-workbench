import SwiftUI

enum TicketAnswer: Equatable {
    case sent(String)
    case held
    case refused
    case stuck

    var state: String {
        switch self {
        case .sent: "sent"
        case .held: "held"
        case .refused: "refused"
        case .stuck: "stuck"
        }
    }
}

/// What a report carries. The names match the server's ticket.
struct CalculationTicket: Encodable {
    struct Input: Encodable { let label: String; let value: String }
    let id: String
    let source: String
    var platform = "ios"
    let appVersion: String
    let toolId: String
    let toolName: String
    let route: String
    let reason: String
    let expected: String
    let reference: String
    let findings: [String]
    let inputs: [Input]
    let results: [String]

    init(id: String, toolId: String, toolName: String, reason: String, expected: String, basis: String,
         findings: [String], inputs: [(String, String)], result: String) {
        func cut(_ text: String, _ size: Int) -> String { String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(size)) }
        self.id = id
        source = findings.isEmpty ? "USER" : "AI_ASSIST"
        appVersion = cut(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "", 80)
        self.toolId = toolId
        self.toolName = toolName
        route = "app:" + toolId
        self.reason = cut(reason, 2000)
        self.expected = cut(expected, 500)
        reference = cut(basis, 500)
        self.findings = findings
        self.inputs = inputs.filter { !$0.1.isEmpty }.prefix(80).map { Input(label: cut($0.0, 160), value: cut($0.1, 200)) }
        results = Array(result.components(separatedBy: .newlines).map { cut($0, 300) }.filter { !$0.isEmpty }.prefix(60))
    }

    /// Results no calculator should show, whatever was entered.
    static func problems(_ result: String) -> [String] {
        result.components(separatedBy: .newlines)
            .filter { $0.range(of: #"(?<!\w)(nan|inf|infinity)(?!\w)"#, options: [.regularExpression, .caseInsensitive]) != nil }
            .prefix(6).map { "“\($0.trimmingCharacters(in: .whitespaces).prefix(160))” is a failed calculation, not a value." }
    }
}

/// Keeps each ticket under the account that wrote it until the server has stored it, so it is never sent as someone else.
@MainActor
enum CalculationTickets {
    private static let limit = 20
    private static func key(_ user: String) -> String { "ewb.ios.calculationTickets.v1." + user }
    private static func waiting(_ user: String) -> [String] { UserDefaults.standard.stringArray(forKey: key(user)) ?? [] }
    private static func save(_ rows: [String], _ user: String) {
        if rows.isEmpty { UserDefaults.standard.removeObject(forKey: key(user)) } else { UserDefaults.standard.set(rows, forKey: key(user)) }
    }

    /// The ticket's ID, or nil when the text is not a ticket.
    nonisolated static func id(of raw: String) -> String? {
        guard raw.utf8.count <= 200_000,
              let row = try? JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any],
              let id = row["id"] as? String, UUID(uuidString: id) != nil else { return nil }
        return id
    }

    static func file(_ raw: String, account: CloudAccountSession) async -> TicketAnswer {
        guard let user = account.identity?.username else { return .stuck }
        guard id(of: raw) != nil else { return .refused }
        var rows = waiting(user)
        let kept = rows.contains(raw) || rows.count < limit
        if kept && !rows.contains(raw) { rows.append(raw); save(rows, user) }
        let answer = await send(raw, account)
        if answer == .held { return kept ? .held : .stuck }
        save(waiting(user).filter { $0 != raw }, user)
        return answer
    }

    /// Called after a sign-in is verified. The server knows each ID, so a repeat never makes a second ticket.
    static func flush(_ account: CloudAccountSession) async {
        guard let user = account.identity?.username else { return }
        for raw in waiting(user) {
            guard account.identity?.username == user, await send(raw, account) != .held else { return }
            save(waiting(user).filter { $0 != raw }, user)
        }
    }

    private static func send(_ raw: String, _ account: CloudAccountSession) async -> TicketAnswer {
        do {
            let data = try await account.sendTicket(Data(raw.utf8))
            guard let reply = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  reply["saved"] as? Bool == true, let reference = reply["reference"] as? String else { return .held }
            return .sent(reference)
        } catch CloudError.refused {
            return .refused
        } catch {
            return .held
        }
    }
}

/// Goes under a native calculator's result. Callers leave out names, projects and pay, and hide it while a result is out of date.
struct FlagResultButton: View {
    let toolId: String
    let toolName: String
    let inputs: [(String, String)]
    let result: String
    @State private var open = false

    var body: some View {
        let findings = CalculationTicket.problems(result)
        VStack(alignment: .leading, spacing: 6) {
            ForEach(findings, id: \.self) { Text($0).font(.footnote).foregroundStyle(.orange) }
            Button { open = true } label: {
                Label("Report a questionable result", systemImage: "flag").frame(minHeight: 44)
            }
            .font(.subheadline)
        }
        .sheet(isPresented: $open) {
            FlagResultForm(toolId: toolId, toolName: toolName, inputs: inputs, result: result, findings: findings)
        }
    }
}

private struct FlagResultForm: View {
    let toolId: String
    let toolName: String
    let inputs: [(String, String)]
    let result: String
    let findings: [String]
    @EnvironmentObject private var account: CloudAccountSession
    @Environment(\.dismiss) private var dismiss
    @State private var id = UUID().uuidString.lowercased()
    @State private var reason = ""
    @State private var expected = ""
    @State private var basis = ""
    @State private var status = ""
    @State private var busy = false
    @State private var finished = false

    var body: some View {
        NavigationStack {
            Form {
                Section(toolName) {
                    ForEach(findings, id: \.self) { Text($0) }
                    TextField(findings.isEmpty ? "What looks wrong, and why?" : "Anything to add? (optional)", text: $reason, axis: .vertical)
                        .lineLimit(3...8)
                    TextField("What did you expect? (optional)", text: $expected)
                    TextField("What is that based on? (optional)", text: $basis)
                }
                .disabled(busy || finished)
                Section {
                    DisclosureGroup("See everything that is sent") {
                        Text((inputs.filter { !$0.1.isEmpty }.map { $0.0 + ": " + $0.1 } + ["", result]).joined(separator: "\n"))
                            .font(.footnote)
                    }
                } footer: {
                    Text("Give a rule number, a nameplate or a hand calculation if you have one. Leave out customer and project names. Your account name goes with it. Do not use this result until you have checked it another way.")
                }
                if !status.isEmpty { Text(status) }
                if !finished {
                    Button("Send to the developers") { send() }.disabled(busy)
                }
            }
            .navigationTitle("Questionable result")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(finished ? "Close" : "Cancel") { dismiss() }.disabled(busy) } }
        }
        .interactiveDismissDisabled(busy)
    }

    private func send() {
        let ticket = CalculationTicket(id: id, toolId: toolId, toolName: toolName, reason: reason, expected: expected,
                                       basis: basis, findings: findings, inputs: inputs, result: result)
        guard !ticket.reason.isEmpty || !findings.isEmpty else { status = "Say what looks wrong first."; return }
        guard let data = try? JSONEncoder().encode(ticket) else { status = "This could not be prepared."; return }
        busy = true
        status = "Sending…"
        Task {
            let answer = await CalculationTickets.file(String(decoding: data, as: UTF8.self), account: account)
            busy = false
            switch answer {
            case .sent(let reference): finished = true; status = "Sent. Your ticket is \(reference)."
            case .held: finished = true; status = "Saved on this device. It is sent when you are connected and signed in."
            case .refused: status = "The server did not accept this report. Use the support page instead."
            case .stuck: status = "This could not be sent or saved. Sign in, then try again."
            }
        }
    }
}
