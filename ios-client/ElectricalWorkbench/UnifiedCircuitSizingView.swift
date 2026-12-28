import SwiftUI
import Foundation
import WebKit

/// Field-first iOS circuit review. Works offline, requires user-verified CEC data.
struct UnifiedCircuitSizingView: View {
    @EnvironmentObject private var account: CloudAccountSession
    @State private var project = "Field project"
    @State private var worksheetTitle = "Circuit 1"
    @State private var fieldNotes = ""
    @State private var archiveStatus = "Save a new dated revision after reviewing the circuit."
    @State private var revisions: [CircuitSavedRevision] = []
    @State private var selectedPDFRevision: CircuitSavedRevision?
    @State private var preparedPDF: URL?
    @State private var pdfClient = ""
    @State private var pdfSite = ""
    @State private var pdfReviewer = ""
    @State private var pdfStatus = "Select a saved revision to prepare a PDF calculation report."
    @State private var lastInput: UnifiedCircuitMath.Input?
    @State private var lastResult: UnifiedCircuitMath.Result?
    @State private var lastConductor = ""
    @State private var lastTable = ""
    @State private var loadA = "40"
    @State private var voltageV = "600"
    @State private var phases = 3
    @State private var lengthM = "40"
    @State private var deviceA = "50"
    @State private var multiplier = 1.25
    @State private var freeAir = false
    @State private var conductor = "4 AWG copper"
    @State private var metal = "Copper"
    @State private var wireNote = "Sizes fill in the app’s 75°C planning values. They are not a verified Code table."
    @State private var showWireValues = false
    @State private var table = "Table 2"
    @State private var terminal = 75
    @State private var insulation = 90
    @State private var baseAmpacity = "85"
    @State private var ambient = "1.00"
    @State private var grouping = "1.00"
    @State private var circularMils = "41740"
    @State private var kFactor = "12.9"
    @State private var vdTarget = "3"
    @State private var showVDInputs = false
    @State private var visualPayload: String?
    @State private var showVisual = false
    @State private var output = "Replace sample entries with verified circuit details."

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("CIRCUIT + CONDUCTOR REVIEW")
                    .font(.caption.bold())
                    .foregroundStyle(WorkbenchStyle.cyan)
                Text("One offline worksheet: required current, corrected ampacity, estimated voltage drop, maximum one-way run and a conservative OCPD screen.")
                    .font(.subheadline)
                    .foregroundStyle(WorkbenchStyle.muted)

                VStack(alignment: .leading, spacing: 12) {
                    Text("1 · Circuit").font(.headline)
                    Text("Quick system · changes voltage and phase only")
                        .font(.caption).foregroundStyle(WorkbenchStyle.muted)
                    ScrollView(.horizontal,showsIndicators:false){
                        HStack(spacing:8){
                            systemPreset("120 V · 1φ",voltage:"120",phase:1)
                            systemPreset("208 V · 3φ",voltage:"208",phase:3)
                            systemPreset("347 V · 1φ",voltage:"347",phase:1)
                            systemPreset("600 V · 3φ",voltage:"600",phase:3)
                        }
                    }
                    entry("Actual load current (A)", value: $loadA)
                    entry("System voltage (V)", value: $voltageV)
                    Picker("Circuit type", selection: $phases) {
                        Text("Single-phase two-wire").tag(1)
                        Text("Balanced three-phase").tag(3)
                    }.pickerStyle(.menu)
                    entry("One-way conductor length (m)", value: $lengthM)
                    entry("Selected breaker / fuse (A)", value: $deviceA)
                    Picker("General load-sizing treatment", selection: $multiplier) {
                        Text("100% (non-continuous / approved 100% equipment)").tag(1.0)
                        Text("125% (80%-rated equipment)").tag(1.25)
                    }.pickerStyle(.menu)
                }
                .circuitReviewCard()

                VStack(alignment: .leading, spacing: 12) {
                    Text("2 · Conductor and site conditions").font(.headline)
                    Picker("Wire size", selection: sizeChoice) {
                        Text("My own values").tag("")
                        ForEach(WireSizes.list(metal), id: \.name) { size in
                            Text(size.name).tag(size.name)
                        }
                    }.pickerStyle(.menu)
                    Picker("Metal", selection: metalChoice) {
                        ForEach(WireSizes.metals, id: \.self) { value in
                            Text(value).tag(value)
                        }
                    }.pickerStyle(.segmented)
                    Picker("How the wires run", selection: $freeAir) {
                        Text("Conduit or cable").tag(false)
                        Text("Single wires in free air, continuous load").tag(true)
                    }.pickerStyle(.menu)
                    Text("Pick free air only for single wires spaced apart that carry a continuous load. The size list holds conduit values, so in free air it can run large. Enter your Table 1 or 3 value for a closer size.")
                        .font(.footnote).foregroundStyle(WorkbenchStyle.muted)
                    Button { suggestSize() } label: {
                        Text("Find the smallest size that fits").frame(maxWidth: .infinity, minHeight: 34)
                    }
                    .buttonStyle(.bordered)
                    Text(wireNote).font(.footnote).foregroundStyle(WorkbenchStyle.muted)
                    entry("Verified ambient factor (Table 5A)", value: $ambient)
                    entry("Verified grouping factor (Table 5C)", value: $grouping)
                    Text("1 means no correction. Hot rooms and crowded conduit lower what a wire can carry.")
                        .font(.footnote).foregroundStyle(WorkbenchStyle.muted)
                    Button(showWireValues ? "Hide table values and temperatures" : "Table values and temperatures") {
                        showWireValues.toggle()
                    }
                    .buttonStyle(.bordered)
                    if showWireValues {
                        Text("Use the actual equipment TERMINATION-temperature ampacity column, not the conductor's higher insulation column.")
                            .foregroundStyle(.orange)
                            .font(.footnote)
                        entry("Selected conductor / trade size", value: $conductor, numeric: false)
                        Picker("Applicable CEC table", selection: $table) {
                            ForEach(["Table 1", "Table 2", "Table 3", "Table 4"], id: \.self) { value in
                                Text(value).tag(value)
                            }
                        }.pickerStyle(.menu)
                        Picker("Verified termination temperature", selection: terminalChoice) {
                            ForEach([60,75,90], id: \.self) { value in
                                Text("\(value)°C").tag(value)
                            }
                        }.pickerStyle(.menu)
                        Picker("Insulation temperature", selection: $insulation) {
                            ForEach([60,75,90], id: \.self) { value in
                                Text("\(value)°C").tag(value)
                            }
                        }.pickerStyle(.menu)
                        entry("Ampacity from termination column (A)", value: $baseAmpacity)
                    }
                    Button(showVDInputs ? "Hide voltage-drop inputs" : "Edit voltage-drop inputs") {
                        showVDInputs.toggle()
                    }
                    .buttonStyle(.bordered)
                    if showVDInputs {
                        entry("Conductor area (circular mils)", value: $circularMils)
                        entry("Resistance K factor (Ω·cmil/ft)", value: $kFactor)
                        entry("User-selected voltage-drop target (%)", value: $vdTarget)
                    } else {
                        Text("VD uses sample area \(circularMils) cmil, K \(kFactor), target \(vdTarget)%. Expand to confirm.")
                            .font(.caption)
                            .foregroundStyle(WorkbenchStyle.muted)
                    }
                }
                .circuitReviewCard()

                Button {
                    calculate()
                } label: {
                    Label("Review circuit", systemImage: "function")
                        .frame(maxWidth: .infinity, minHeight: 46)
                }
                .buttonStyle(.borderedProminent)
                .tint(WorkbenchStyle.cyan)
                .foregroundStyle(WorkbenchStyle.background)

                VStack(alignment: .leading, spacing: 10) {
                    Text("3 · Worked result").font(.headline)
                    if let input=lastInput, let result=lastResult {
                        if input==currentInput() {
                            CalculationPicture(picture: CalculatedPicture(kind: "circuitOut", text: "reviewed", fields: [
                                "voltageV": "\(input.voltageV)", "phases": "\(input.phases)", "loadA": "\(input.loadA)",
                                "selectedOcpdA": "\(input.selectedOcpdA)", "oneWayLengthM": "\(input.oneWayLengthM)",
                                "maxVoltageDropPercent": "\(input.maxVoltageDropPercent)"
                            ], data: ["design": result.designCurrentA, "ampacity": result.adjustedAmpacityA,
                                      "dropV": result.voltageDropV, "dropPercent": result.voltageDropPercent]))
                            if let device = sizedDevice(input, result) { SizedDevicePanel(device: device) }
                            FlagResultButton(toolId: "native-circuit", toolName: "Circuit sizing", inputs: reportInputs(input), result: reportLines(result))
                        } else {
                            Text("Inputs changed. Calculate again to update this result.")
                                .font(.footnote.bold()).foregroundStyle(.orange)
                        }
                    }
                    Text(output)
                        .font(.subheadline.monospacedDigit())
                        .fixedSize(horizontal: false, vertical: true)
                        .textSelection(.enabled)
                    if let input=lastInput, let result=lastResult {
                        Button("2D / 3D circuit visualization") {
                            let payload: [String: Any] = ["phases":input.phases,"cm":input.circularMils,"voltage":input.voltageV,"load":input.loadA,"design":result.designCurrentA,"ampacity":result.adjustedAmpacityA,"vd":result.voltageDropPercent,"target":input.maxVoltageDropPercent,"label":lastConductor,"insulation":input.insulationC]
                            if let data=try? JSONSerialization.data(withJSONObject: payload), let value=String(data:data,encoding:.utf8) {
                                visualPayload=value
                                showVisual=true
                            }
                        }.buttonStyle(.borderedProminent)
                        .sheet(isPresented:$showVisual) {
                            NavigationStack {
                                CircuitVisualWebView(payload:visualPayload ?? "null")
                                    .navigationTitle("Circuit visualization")
                                    .navigationBarTitleDisplayMode(.inline)
                                    .toolbar { ToolbarItem(placement:.cancellationAction) { Button("Done") { showVisual=false } } }
                            }
                        }
                    }
                    ShareLink(item: "Electrical Workbench · Circuit Review\n" + output) {
                        Label("Share worksheet", systemImage: "square.and.arrow.up")
                    }
                    .font(.subheadline)
                }
                .circuitReviewCard()

                VStack(alignment: .leading, spacing: 11) {
                    Text("4 · Save to project").font(.headline)
                    Text("Each save retains all inputs, numeric results, the worked explanation, source assumptions and the revision date. Previous revisions are not overwritten.")
                        .font(.footnote).foregroundStyle(WorkbenchStyle.muted)
                    entry("Project name", value: $project, numeric: false)
                    entry("Worksheet title", value: $worksheetTitle, numeric: false)
                    entry("Verification / field notes", value: $fieldNotes, numeric: false)
                    Button {
                        saveRevision()
                    } label: {
                        Label("Save new worksheet revision", systemImage: "square.and.arrow.down")
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.borderedProminent)
                    Text(archiveStatus)
                        .font(.footnote).foregroundStyle(.orange)
                    if !revisions.isEmpty {
                        Text("Previous revisions in this project").font(.subheadline.bold())
                        ForEach(revisions.prefix(25)) { rev in
                            Button {
                                openRevision(rev)
                            } label: {
                                VStack(alignment:.leading,spacing:3) {
                                    Text(rev.title + " · revision " + String(rev.revision))
                                        .font(.subheadline.bold())
                                    Text(rev.saved).font(.caption)
                                }
                                .frame(maxWidth:.infinity,alignment:.leading)
                            }
                            .buttonStyle(.bordered)
                        }
                        ShareLink(item:CircuitProjectStore.exportJSON(
                            user:account.username,project:project)) {
                            Label("Share project JSON backup",systemImage:"square.and.arrow.up")
                        }
                        .font(.subheadline)
                        Divider()
                        Text("Saved circuit PDF report").font(.headline)
                        Text("Select a saved revision above. PDF includes its inputs, calculations, assumptions, original results and reviewer/signature section.")
                            .font(.footnote).foregroundStyle(WorkbenchStyle.muted)
                        entry("Client / employer (PDF)",value:$pdfClient,numeric:false)
                        entry("Site / location (PDF)",value:$pdfSite,numeric:false)
                        entry("Reviewer (optional)",value:$pdfReviewer,numeric:false)
                        Button {
                            generatePDF()
                        } label: {
                            Label("Prepare selected revision PDF",systemImage:"doc.richtext")
                                .frame(maxWidth:.infinity,minHeight:44)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(selectedPDFRevision == nil)
                        if let preparedPDF {
                            ShareLink(item:preparedPDF) {
                                Label("Share / save PDF file",systemImage:"square.and.arrow.up")
                            }
                            .font(.subheadline.bold())
                        }
                        Text(pdfStatus).font(.footnote).foregroundStyle(.orange)
                    }
                }
                .circuitReviewCard()

                Text("NOT CODE VERIFIED. Verify official CEC 2024 / Ontario tables and amendments, actual termination marks, insulation, installation method, neutral counting, current and OCPD rules. The K-factor drop model is approximate and excludes upstream feeder drop; motor and transformer exceptions require separate review. No conductor size is automatically approved.")
                    .font(.footnote)
                    .foregroundStyle(.orange)
            }
            .padding(15)
            .frame(maxWidth: 740)
            .frame(maxWidth: .infinity)
        }
        .background(WorkbenchStyle.background)
        .safeAreaInset(edge: .bottom) { liveAnswer }
        .navigationTitle("Circuit sizing")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { refreshRevisions() }
        .onChange(of: project) { _, _ in refreshRevisions() }
        .onReceive(NotificationCenter.default.publisher(for: .ewbAccountSyncUpdated)) { _ in
            refreshRevisions()
        }
    }

    /// The answer in one line and three checks, kept on screen while typing.
    @ViewBuilder private var liveAnswer: some View {
        let live = currentInput()
        let answer = live.flatMap { UnifiedCircuitMath.calculate($0) }
        VStack(alignment: .leading, spacing: 4) {
            if let live, let answer {
                let limit = pickedSize.flatMap { WireSizes.smallLimit($0.name, metal) }
                let small = live.selectedOcpdA > (limit ?? Double.greatestFiniteMagnitude)
                let breaker = answer.protectionScreenFits && !small
                let problems = liveProblems(answer, small: small, limit: limit)
                Text(problems.isEmpty ? "Numbers fit, not Code verified" : problems)
                    .font(.subheadline.bold())
                    .foregroundStyle(problems.isEmpty ? Color.green : Color.orange)
                HStack(spacing: 14) {
                    liveCheck(answer.ampacityArithmeticFits, "Wire", plain(answer.adjustedAmpacityA) + " A")
                    liveCheck(answer.voltageDropArithmeticFits, "Drop", plain(answer.voltageDropPercent) + "%")
                    liveCheck(breaker, "Breaker", plain(live.selectedOcpdA) + " A")
                }
            } else {
                Text("No answer yet. Check the inputs.").font(.subheadline.bold()).foregroundStyle(.orange)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 16)
        .padding(.vertical, 9)
        .background(WorkbenchStyle.surface)
        .accessibilityElement(children: .combine)
    }

    /// The breaker or fuse to draw, or nil when its size does not fit the load and the wire.
    private func sizedDevice(_ input: UnifiedCircuitMath.Input, _ result: UnifiedCircuitMath.Result) -> SizedDevice? {
        let limit = WireSizes.match(input, description: conductor, metal: metal).flatMap { WireSizes.smallLimit($0.name, metal) }
        guard result.protectionScreenFits, input.voltageV <= 600,
              input.selectedOcpdA <= (limit ?? Double.greatestFiniteMagnitude) else { return nil }
        return SizedDevice(title: "Circuit", job: "general", amps: input.selectedOcpdA, volts: input.voltageV, phases: Int(input.phases))
    }

    private func liveCheck(_ fits: Bool, _ name: String, _ value: String) -> some View {
        Text((fits ? "✓ " : "✗ ") + name + " " + value).font(.footnote.weight(.semibold))
    }

    private func liveProblems(_ answer: UnifiedCircuitMath.Result, small: Bool, limit: Double?) -> String {
        var list: [String] = []
        if !answer.ampacityArithmeticFits { list.append("wire is too small") }
        if !answer.voltageDropArithmeticFits { list.append("too much voltage drop") }
        if small, let limit {
            list.append("breaker is above the app’s " + plain(limit) + " A limit for this wire")
        } else if !answer.protectionScreenFits {
            list.append("check the breaker")
        }
        let text = list.joined(separator: ", ")
        return text.prefix(1).uppercased() + text.dropFirst()
    }

    private func plain(_ value: Double) -> String {
        value == value.rounded() ? String(format: "%.0f", value) : String(format: "%.2f", value)
    }

    private var pickedSize: WireSizes.Size? {
        currentInput().flatMap { WireSizes.match($0, description: conductor, metal: metal) }
    }

    private var sizeChoice: Binding<String> {
        Binding(get: { pickedSize?.name ?? "" }, set: { name in
            if let size = WireSizes.list(metal).first(where: { $0.name == name }) {
                useSize(size)
                wireNote = "Filled in the app’s 75°C planning values for " + WireSizes.label(size, metal) + ". Check them against your Code book."
            } else {
                if pickedSize != nil { conductor = "My wire" }
                showWireValues = true
                wireNote = "Enter the values from your own table below."
            }
        })
    }

    private var metalChoice: Binding<String> {
        Binding(get: { metal }, set: { choice in
            let name = pickedSize?.name
            metal = choice
            if let size = WireSizes.list(choice).first(where: { $0.name == name }) {
                useSize(size)
            } else {
                baseAmpacity = ""; circularMils = ""; kFactor = plainK(choice); conductor = choice + " wire"
                showWireValues = true
                wireNote = "Pick a size, or enter your own " + choice.lowercased() + " values below."
            }
        })
    }

    private var terminalChoice: Binding<Int> {
        Binding(get: { terminal }, set: { value in
            // The app holds 75°C values only, so another temperature needs a figure from the Code book.
            if pickedSize != nil && value != 75 {
                baseAmpacity = ""; conductor = metal + " wire"
                wireNote = "The app only holds 75°C values. Enter the ampacity from your table for \(value)°C."
            }
            terminal = value
        })
    }

    private func plainK(_ metal: String) -> String { String(format: "%.1f", WireSizes.k(metal)) }

    private func useSize(_ size: WireSizes.Size) {
        conductor = WireSizes.label(size, metal)
        table = WireSizes.table(metal)
        terminal = 75
        if insulation < 75 { insulation = 90 }
        baseAmpacity = String(format: "%.0f", size.amps)
        circularMils = String(format: "%.0f", size.circularMils)
        kFactor = plainK(metal)
    }

    private func suggestSize() {
        // Only the load, run, breaker and corrections matter here; the wire values are what is being looked for.
        guard let load = finite(loadA), let volts = finite(voltageV), let distance = finite(lengthM),
              let breaker = finite(deviceA), let ambientFactor = finite(ambient),
              let groupingFactor = finite(grouping), let target = finite(vdTarget),
              let first = WireSizes.list(metal).first else {
            wireNote = "Check the load, voltage, run, breaker and correction factors first."
            return
        }
        let wanted = UnifiedCircuitMath.Input(
            loadA: load, designMultiplier: multiplier, voltageV: volts, phases: phases, oneWayLengthM: distance,
            circularMils: first.circularMils, kOhmCircularMilPerFoot: WireSizes.k(metal),
            terminalColumnAmpacityA: first.amps, terminalC: 75, insulationC: 90,
            ambientFactor: ambientFactor, groupingFactor: groupingFactor,
            selectedOcpdA: breaker, maxVoltageDropPercent: target, freeAir: freeAir)
        if UnifiedCircuitMath.calculate(wanted) == nil {
            wireNote = "Check the load, voltage, run, breaker and correction factors first."
        } else if let size = WireSizes.smallest(wanted, metal: metal) {
            useSize(size)
            wireNote = WireSizes.label(size, metal) + " is the smallest size in the app’s 75°C list that passes all three checks. A starting point only: check it against your Code book."
        } else if breaker < load * multiplier {
            wireNote = "The breaker is smaller than this load needs. Change the breaker first."
        } else {
            wireNote = "No single wire in the app’s " + metal.lowercased() + " list fits. Review the breaker, the run length or parallel wires."
        }
    }

    private func systemPreset(_ title:String,voltage:String,phase:Int)->some View {
        Button(title){
            voltageV=voltage
            phases=phase
            lastInput=nil
            lastResult=nil
            output="System selected. Confirm actual load and conductor settings, then recalculate."
        }
        .buttonStyle(.bordered)
        .controlSize(.regular)
    }

    @ViewBuilder
    private func entry(_ label: String, value: Binding<String>, numeric: Bool = true) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label).font(.subheadline.weight(.medium))
            TextField("Enter " + label.lowercased(), text: value)
                .keyboardType(numeric ? .decimalPad : .default)
                .padding(11)
                .background(WorkbenchStyle.background, in: RoundedRectangle(cornerRadius: 9))
                .accessibilityLabel(label)
        }
    }

    private func finite(_ value: String) -> Double? {
        guard let number = Double(value.trimmingCharacters(in: .whitespaces)),
              number.isFinite else { return nil }
        return number
    }

    private func fmt(_ number: Double) -> String {
        String(format: "%.2f", number)
    }

    private func calculate() {
        lastInput=nil;lastResult=nil
        guard let input=currentInput() else {
            output="Enter finite numeric measurements. Sample values are not verified Code data."
            return
        }
        guard let result=UnifiedCircuitMath.calculate(input) else {
            output="Calculation unavailable. Check positive values, 60/75/90°C terminal and insulation compatibility, correction factors ≤1, and a VD target below 100%."
            return
        }
        lastInput=input;lastResult=result
        lastConductor=conductor;lastTable=table
        let load=input.loadA,base=input.terminalColumnAmpacityA
        let ambientFactor=input.ambientFactor,groupingFactor=input.groupingFactor
        let breaker=input.selectedOcpdA,target=input.maxVoltageDropPercent
        var limitLine = ""
        if let size = WireSizes.match(input, description: conductor, metal: metal),
           let top = WireSizes.smallLimit(size.name, metal) {
            limitLine = "\nApp small-wire breaker limit for " + WireSizes.label(size, metal) + " = " + fmt(top) + " A: "
                + (breaker > top ? "EXCEEDED" : "WITHIN LIMIT")
        }
        let sizing = input.freeAir ? "÷ " + fmt(result.conductorLoading) + " (single wires in free air)" : "× " + fmt(multiplier)
        output = """
        \(conductor) · \(table), \(terminal)°C terminations

        1 · CURRENT / AMPACITY
        Design = \(fmt(load)) \(sizing) = \(fmt(result.designCurrentA)) A
        Adjusted ampacity = \(fmt(base)) × \(fmt(ambientFactor)) × \(fmt(groupingFactor)) = \(fmt(result.adjustedAmpacityA)) A
        Margin = \(fmt(result.conductorMarginA)) A
        Ampacity screen: \(result.ampacityArithmeticFits ? "WITHIN ENTERED LIMIT" : "FAIL")

        2 · VOLTAGE DROP
        Estimated drop = \(fmt(result.voltageDropV)) V (\(fmt(result.voltageDropPercent))%)
        Entered target = \(fmt(result.allowableDropV)) V (\(fmt(target))%)
        VD screen: \(result.voltageDropArithmeticFits ? "WITHIN ENTERED TARGET" : "EXCEEDS TARGET")
        Minimum conductor area for entered VD target = \(fmt(result.minimumCircularMilsForDrop)) circular mils
        Maximum one-way run at selected area = \(fmt(result.maximumOneWayLengthM)) m

        3 · GENERAL-CIRCUIT DEVICE SCREEN
        Entered breaker/fuse = \(fmt(breaker)) A. Smallest for this load = \(fmt(result.breakerMinimumA)) A
        Conservative screen: \(result.protectionScreenFits ? "WITHIN INPUT BOUNDS" : "REVIEW DEVICE / LOAD / CONDUCTOR")\(limitLine)

        NOT CODE VERIFIED. No automatic conductor/OCPD approval. Confirm verified tables, terminal markings and actual wiring method. Voltage drop is a resistive K-factor estimate.
        """
    }
    private func reportInputs(_ input: UnifiedCircuitMath.Input) -> [(String, String)] {
        var rows: [(String, String)] = [("Voltage (V)", "\(input.voltageV)"), ("Phases", "\(input.phases)"), ("Load (A)", "\(input.loadA)")]
        rows.append(("Load factor", "\(input.designMultiplier)"))
        rows.append(("Breaker or fuse (A)", "\(input.selectedOcpdA)"))
        rows.append(("One-way length (m)", "\(input.oneWayLengthM)"))
        rows.append(("Area (circular mils)", "\(input.circularMils)"))
        rows.append(("K factor", "\(input.kOhmCircularMilPerFoot)"))
        rows.append(("Ampacity reference", table))
        rows.append(("Column ampacity (A)", "\(input.terminalColumnAmpacityA)"))
        rows.append(("Termination (°C)", "\(input.terminalC)"))
        rows.append(("Insulation (°C)", "\(input.insulationC)"))
        rows.append(("Ambient factor", "\(input.ambientFactor)"))
        rows.append(("Grouping factor", "\(input.groupingFactor)"))
        rows.append(("Voltage-drop limit (%)", "\(input.maxVoltageDropPercent)"))
        return rows
    }

    private func reportLines(_ result: UnifiedCircuitMath.Result) -> String {
        "Design current: \(result.designCurrentA) A\nAdjusted ampacity: \(result.adjustedAmpacityA) A\nVoltage drop: \(result.voltageDropV) V (\(result.voltageDropPercent)%)"
    }

    private func currentInput() -> UnifiedCircuitMath.Input? {
        guard let load=finite(loadA),let volts=finite(voltageV),
              let distance=finite(lengthM),let breaker=finite(deviceA),
              let base=finite(baseAmpacity),let ambientFactor=finite(ambient),
              let groupingFactor=finite(grouping),let area=finite(circularMils),
              let k=finite(kFactor),let target=finite(vdTarget) else {return nil}
        return UnifiedCircuitMath.Input(
            loadA:load,designMultiplier:multiplier,voltageV:volts,
            phases:phases,oneWayLengthM:distance,
            circularMils:area,kOhmCircularMilPerFoot:k,
            terminalColumnAmpacityA:base,terminalC:terminal,
            insulationC:insulation,ambientFactor:ambientFactor,
            groupingFactor:groupingFactor,selectedOcpdA:breaker,
            maxVoltageDropPercent:target,freeAir:freeAir
        )
    }

    private func refreshRevisions() {
        selectedPDFRevision=nil
        preparedPDF=nil
        revisions=CircuitProjectStore.rows(user:account.username,
            project:project.trimmingCharacters(in:.whitespacesAndNewlines))
    }

    private func saveRevision() {
        guard let input=currentInput(),let calculated=lastInput,
              let outputValues=lastResult,input==calculated,
              conductor==lastConductor,table==lastTable else {
            archiveStatus="Calculate the current fields before saving; a previous result may be stale."
            return
        }
        do {
            let number=try CircuitProjectStore.save(
                user:account.username,project:project,title:worksheetTitle,
                notes:fieldNotes,conductor:conductor,table:table,
                input:input,result:outputValues,report:output)
            refreshRevisions()
            archiveStatus="Saved revision \(number) locally. Account synchronization runs when connected."
        }catch {
            archiveStatus="Not saved: "+error.localizedDescription
        }
    }

    private func generatePDF() {
        guard let revision=selectedPDFRevision else {
            pdfStatus="Select a saved revision before exporting."
            return
        }
        do {
            preparedPDF=try CircuitProjectPDF.prepare(
                record:revision.raw,client:pdfClient,site:pdfSite,reviewer:pdfReviewer)
            pdfStatus="PDF created for \(revision.title) · revision \(revision.revision). Select Share / save PDF to export the file."
        } catch {
            preparedPDF=nil
            pdfStatus="PDF could not be generated: "+error.localizedDescription
        }
    }

    private func openRevision(_ record:CircuitSavedRevision) {
        guard let data=record.raw["inputs"] as? [String:Any] else {
            archiveStatus="Saved revision is missing its input fields."
            return
        }
        func num(_ key:String,_ fallback:String)->String {
            (data[key] as? NSNumber)?.stringValue ?? fallback
        }
        selectedPDFRevision=record
        preparedPDF=nil
        pdfStatus="Selected \(record.title) · revision \(record.revision) for PDF export."
        loadA=num("loadA",loadA);voltageV=num("voltageV",voltageV)
        phases=(data["phases"] as? NSNumber)?.intValue ?? phases
        lengthM=num("oneWayLengthM",lengthM)
        deviceA=num("selectedOcpdA",deviceA)
        multiplier=(data["designMultiplier"] as? NSNumber)?.doubleValue ?? multiplier
        freeAir=(data["freeAir"] as? NSNumber)?.intValue == 1
        conductor=data["conductorDescription"] as? String ?? conductor
        metal=conductor.lowercased().contains("alum") ? "Aluminum" : "Copper"
        table=data["tableReference"] as? String ?? table
        terminal=(data["terminalC"] as? NSNumber)?.intValue ?? terminal
        insulation=(data["insulationC"] as? NSNumber)?.intValue ?? insulation
        baseAmpacity=num("terminalColumnAmpacityA",baseAmpacity)
        ambient=num("ambientFactor",ambient);grouping=num("groupingFactor",grouping)
        circularMils=num("circularMils",circularMils)
        kFactor=num("kOhmCircularMilPerFoot",kFactor)
        vdTarget=num("maxVoltageDropPercent",vdTarget)
        project=record.project;worksheetTitle=record.title
        fieldNotes=(record.raw["assumptions"] as? [String:Any])?["notes"] as? String ?? ""
        output=(record.raw["result"] as? String ?? "") + "\n\nOpened archived revision. Recalculate to save any changes."
        lastInput=nil;lastResult=nil
        archiveStatus="Loaded \(record.title) · revision \(record.revision) · \(record.saved) (NOT CODE VERIFIED)"
    }

}

private struct CircuitReviewCard: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(WorkbenchStyle.surface, in: RoundedRectangle(cornerRadius: 14))
    }
}

private extension View {
    func circuitReviewCard() -> some View { modifier(CircuitReviewCard()) }
}

private struct CircuitVisualWebView: UIViewRepresentable {
    let payload: String
    func makeUIView(context: Context) -> WKWebView {
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let view=WKWebView(frame:.zero,configuration:config)
        if let url=Bundle.main.url(forResource:"circuit-visual",withExtension:"html"),
           let html=try? String(contentsOf:url,encoding:.utf8) {
            let safe=payload.replacingOccurrences(of:"<",with:"\\u003c")
            view.loadHTMLString(html.replacingOccurrences(of:"const supplied=null;",with:"const supplied="+safe+";"),baseURL:nil)
        }
        return view
    }
    func updateUIView(_ view: WKWebView,context: Context) {}
}
