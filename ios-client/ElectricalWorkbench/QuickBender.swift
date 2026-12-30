import SwiftUI
import Foundation

/// Fast field calculations. Dimensions are conduit-centreline geometry; shoe marks require verification.
private enum BendMode: String, CaseIterable, Identifiable {
    case offset = "Offset"
    case rolling = "Rolling"
    case stub = "90° stub"
    case back = "Back-to-back 90s"
    case gooseneck = "Gooseneck / shepherd’s hook"
    case saddle3 = "Three-point saddle"
    case saddle4 = "Four-point saddle"
    case kicked90 = "Kicked 90°"
    var id: String { rawValue }
    /// Both of these bend a second 90 that is marked from the back of the first.
    var hasSecondNinety: Bool { self == .back || self == .gooseneck }
    var startsWithNinety: Bool { self == .stub || self == .kicked90 || hasSecondNinety }
}

/// STAR marks the back of a 90 (full distance, no deduct). ARROW needs the shoe deduct and the opposite hook direction.
private enum NinetyMark: String, CaseIterable, Identifiable {
    case arrow = "ARROW"
    case star = "STAR"
    var id: String { rawValue }
}

private enum BendUnits: String, CaseIterable, Identifiable {
    case mm = "mm"
    case inches = "in"
    var id: String { rawValue }
    var stock: Double { self == .mm ? 3048 : 120 }
}

private func bendLength(_ raw: String, inches: Bool) -> Double? {
    var s = raw.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "″", with: "").replacingOccurrences(of: "\"", with: "").replacingOccurrences(of: "−", with: "-")
    for (glyph, fraction) in ["¼":"1/4","½":"1/2","¾":"3/4","⅛":"1/8","⅜":"3/8","⅝":"5/8","⅞":"7/8"] { s = s.replacingOccurrences(of: glyph, with: " " + fraction) }
    s = s.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: #"\s*/\s*"#, with: "/", options: .regularExpression)
    if let n = Double(s), n.isFinite { return n }
    guard inches, let re = try? NSRegularExpression(pattern: #"^([+-]?)(?:(\d+)[ -]+)?(\d+)/(\d+)$"#), let m = re.firstMatch(in: s, range: NSRange(s.startIndex..., in:s)) else { return nil }
    func part(_ n:Int)->String { guard let range=Range(m.range(at:n),in:s) else{return ""};return String(s[range]) }
    guard let p=Double(part(3)),let d=Double(part(4)),d>0 else{return nil}
    let value=((Double(part(2)) ?? 0)+p/d)*(part(1)=="-" ? -1 : 1)
    return value.isFinite ? value : nil
}
private func bendEntry(_ value: Double, inches: Bool) -> String {
    if inches && value.isFinite && abs(value)<1000000 {
        for d in [2,4,8,16,32,64] {
            let ticks=Int((abs(value)*Double(d)).rounded())
            if abs(abs(value)*Double(d)-Double(ticks))<1e-8 {
                let w=ticks/d,p=ticks%d
                return (value<0 ? "-" : "")+(p==0 ? String(w) : (w>0 ? "\(w) " : "")+"\(p)/\(d)")
            }
        }
    }
    return String(format:"%.6f",value).replacingOccurrences(of:#"\.?0+$"#,with:"",options:.regularExpression)
}

private struct PencilMark: Identifiable {
    let id: String
    let distance: Double
    let shoeReference: String
}

private struct BendPlan {
    let marks: [PencilMark]
    let spacing: Double?
    let shrink: Double?
    let detail: String
    let warning: String
    var steps: [String] = []
}

private enum PlanState {
    case waiting(String)
    case invalid(String)
    case ready(BendPlan)
}

private enum FieldError: Error {
    case invalid(String)
    var message: String {
        switch self {
        case .invalid(let message): message
        }
    }
}

struct QuickBenderView: View {
    @State private var mode: BendMode = .offset
    @State private var units: BendUnits = .mm
    @State private var angle: Double = 30
    @State private var farCritical = false

    @State private var rise = ""
    @State private var roll = ""
    @State private var distance = ""
    @State private var finishedStub = ""
    @State private var deduct = ""
    @State private var width = ""
    @State private var riser = ""
    @State private var gain = ""
    @State private var centre = ""
    @State private var saddleMethod = "Traditional"
    @State private var firstNinety: NinetyMark = .arrow
    @State private var secondNinety: NinetyMark = .star
    @AppStorage("ewb.ios.calibration.deduct.mm") private var savedDeductMm = 0.0
    @AppStorage("ewb.ios.calibration.minMarkGap.mm") private var savedMinMarkGapMm = 0.0
    @AppStorage("ewb.ios.calibration.name") private var savedName = ""
    @AppStorage("ewb.ios.calibration.size") private var savedSize = ""
    @AppStorage("ewb.ios.calibration.material") private var savedMaterial = "EMT"
    @State private var minimumGap = ""
    @State private var showOptions = false
    @State private var showMeasureHelp = false
    @State private var showDetailedPlan = false

    @FocusState private var focusedInput: String?

    private func reportLines(_ plan: BendPlan) -> String {
        var lines: [String] = []
        for mark in plan.marks { lines.append("Mark \(mark.id) (\(mark.shoeReference)): " + mark.distance.measurement(units)) }
        if let spacing = plan.spacing { lines.append("Between A and B: " + spacing.measurement(units)) }
        if let shrink = plan.shrink { lines.append("Shrink: " + shrink.measurement(units)) }
        for (number, step) in plan.steps.enumerated() { lines.append("\(number + 1). \(step)") }
        lines.append(plan.detail)
        return lines.joined(separator: "\n")
    }

    private var reportInputs: [(String, String)] {
        [("Units", units.rawValue), ("Angle (°)", "\(angle)"), ("Rise", rise), ("Roll", roll), ("Distance", distance), ("Stub", finishedStub),
         ("Deduct", deduct), ("Width", width), ("Riser", riser), ("Gain", gain), ("Centre", centre), ("Minimum gap", minimumGap),
         ("First 90° mark", firstNinety.rawValue), ("Second 90° mark", secondNinety.rawValue), ("Saddle method", saddleMethod),
         ("Critical bend", farCritical ? "Far" : "Near")]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 9) {
                VStack(alignment: .leading, spacing: 5) {
                    Text("MEASURE → MARK → BEND")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(WorkbenchStyle.cyan)
                    Text("Enter measurements. Read the tape marks.")
                        .font(.subheadline)
                        .foregroundStyle(WorkbenchStyle.muted)
                }

                section {
                    HStack {
                        Text("Bend").font(.subheadline.weight(.semibold))
                        Spacer(minLength: 4)
                        Picker("Bend", selection: $mode) {
                            ForEach(BendMode.allCases) { bend in
                                Text(bend.rawValue).tag(bend)
                            }
                        }
                        .pickerStyle(.menu)
                    }
                    HStack {
                        Text("Units").font(.subheadline.weight(.semibold))
                        Spacer(minLength: 12)
                        Picker("Units", selection: $units) {
                            ForEach(BendUnits.allCases) { unit in
                                Text(unit.rawValue).tag(unit)
                            }
                        }
                        .pickerStyle(.segmented)
                        .frame(maxWidth: 180)
                    }
                }

                section {
                    DisclosureGroup("Bender markings · arrow, star and notches") {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Arrow: stub-ups, regular and box offsets, outside saddle bends.")
                            Text("Star: back of a 90° bend.")
                            Text("Klein three-point saddle centre rim notches")
                                .font(.subheadline.weight(.semibold))
                            Text("60°  ·  45°  ·  30°  →  HOOK")
                                .font(.subheadline.monospaced().weight(.bold))
                            Text("30°: nearest hook (half-circle); 15° outside bends.\n45°: middle notch by triangle; 22.5° outside bends.\n60°: farthest from hook; 30° outside bends.")
                            Text("Match the actual Klein head. Other shoes may differ. Notch identification does not validate spacing or a bend sequence; follow the manufacturer and test on scrap.")
                                .foregroundStyle(WorkbenchStyle.muted)
                            if let url = URL(string: "https://data.kleintools.com/sites/all/product_assets/documents/instructions/klein/ConduitBenderGuide.pdf#page=10") {
                                Link("Klein guide · pages 1 and 10", destination: url)
                            }
                        }
                        .font(.caption)
                        .padding(.top, 6)
                    }
                }

                section {
                    bendInputFields
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(datum)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(WorkbenchStyle.text)
                        Spacer(minLength: 6)
                        Button(showMeasureHelp ? "Hide beginner guide" : "New to bending? Start here") {
                            showMeasureHelp.toggle()
                        }
                        .font(.caption.weight(.bold))
                    }
                    if showMeasureHelp {
                        BendSketch(mode: mode)
                            .frame(height: mode == .gooseneck ? 150 : 108)
                            .accessibilityLabel(sketchDescription)
                        ForEach(Array(measureSteps.enumerated()), id: \.offset) { number, line in
                            Text("\(number + 1). \(line)")
                                .font(.caption)
                                .foregroundStyle(WorkbenchStyle.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        Text("Job dimensions, not bender shoe alignment marks.")
                            .font(.caption2)
                            .foregroundStyle(.orange)
                    }
                }

                section {
                    HStack {
                        Image(systemName: "pencil.line")
                            .foregroundStyle(WorkbenchStyle.cyan)
                        Text("YOUR TAPE MARKS")
                            .font(.subheadline.weight(.bold))
                        Spacer()
                    }
                    switch planState {
                    case .waiting(let message):
                        Text(message)
                            .font(.subheadline)
                            .foregroundStyle(WorkbenchStyle.muted)
                    case .invalid(let message):
                        Label(message, systemImage: "exclamationmark.triangle")
                            .font(.subheadline)
                            .foregroundStyle(.orange)
                            .fixedSize(horizontal: false, vertical: true)
                    case .ready(let plan):
                        ForEach(plan.marks) { mark in
                            HStack(alignment: .center, spacing: 10) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("MARK \(mark.id) · \(mark.shoeReference)")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(WorkbenchStyle.cyan)
                                    if mark.shoeReference.contains("GEOMETRY") {
                                        Text("Planning only · not a shoe mark")
                                            .font(.caption2)
                                            .foregroundStyle(.orange)
                                    }
                                }
                                Spacer(minLength: 6)
                                Text(mark.distance.measurement(units))
                                    .font(.title3.bold().monospacedDigit())
                                    .foregroundStyle(WorkbenchStyle.text)
                                    .minimumScaleFactor(0.8)
                                    .lineLimit(1)
                            }
                            .padding(9)
                            .background(WorkbenchStyle.background, in: RoundedRectangle(cornerRadius: 10))
                        }
                        if let spacing = plan.spacing {
                            summary("Between A & B", spacing.measurement(units))
                        }
                        if let shrink = plan.shrink {
                            summary("Calculated shrink", shrink.measurement(units))
                        }
                        Button(showDetailedPlan ? "Hide bending instructions" : "How to bend this") {
                            showDetailedPlan.toggle()
                        }
                        .font(.caption.weight(.bold))
                        if showDetailedPlan {
                            ForEach(Array(plan.steps.enumerated()), id: \.offset) { number, step in
                                HStack(alignment: .top, spacing: 8) {
                                    Text("\(number + 1)")
                                        .font(.subheadline.bold().monospacedDigit())
                                        .foregroundStyle(WorkbenchStyle.cyan)
                                        .frame(minWidth: 16, alignment: .leading)
                                    Text(step)
                                        .font(.subheadline)
                                        .foregroundStyle(WorkbenchStyle.text)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                                .accessibilityElement(children: .combine)
                            }
                            Text(plan.detail)
                                .font(.caption)
                                .foregroundStyle(WorkbenchStyle.muted)
                        }
                        Label(plan.warning, systemImage: "exclamationmark.shield")
                            .font(.caption)
                            .foregroundStyle(.orange)
                            .fixedSize(horizontal: false, vertical: true)
                        FlagResultButton(toolId: "native-bender", toolName: "Quick bender · " + mode.rawValue, inputs: reportInputs,
                                         result: reportLines(plan))
                    }
                }

                section {
                    Button {
                        showOptions.toggle()
                    } label: {
                        HStack {
                            Text(showOptions ? "Hide bender settings" : "Bender settings")
                            Spacer()
                            Image(systemName: showOptions ? "chevron.up" : "chevron.down")
                        }
                        .font(.subheadline.weight(.semibold))
                    }
                    .buttonStyle(.plain)
                    if showOptions {
                        NavigationLink("Measure / edit shoe calibration") {
                            BenderCalibrationView()
                        }
                        .font(.subheadline)
                    }
                    if showOptions && [.offset, .rolling, .saddle3, .saddle4].contains(mode) {
                        entry("Verified minimum mark spacing (\(units.rawValue))",
                              id: "gap", value: $minimumGap,
                              help: "Use a value confirmed by the shoe maker or a safe, measured test. Blank means NOT VERIFIED.")
                        if savedMinMarkGapMm > 0 {
                            Button {
                                minimumGap = bendEntry(savedMinMarkGapMm / (units == .mm ? 1 : 25.4), inches: units == .inches)
                            } label: {
                                Text("Use measured spacing · \(savedName) (\(savedSize) \(savedMaterial))")
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                    NavigationLink { PortalScreen(title: "3D advanced bender", path: "/bend-instruction-lab.html") } label: {
                        Label("Open 3D conduit preview", systemImage: "cube.transparent")
                            .font(.subheadline)
                    }
                    Text("One straight 10-ft EMT length: \(units.stock.measurement(units)). Marks outside stock or overlapping marks are rejected; optional measured spacing checks are applied when entered. Bend arcs, hook access and springback still require a field check.")
                        .font(.caption)
                        .foregroundStyle(WorkbenchStyle.muted)
                }
            }
            .padding(14)
            .frame(maxWidth: 740)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(WorkbenchStyle.background)
        .navigationTitle("Quick bender")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") { focusedInput = nil }
            }
        }
        .onChange(of: units) { oldValue, newValue in
            guard oldValue != newValue else { return }
            let factor: Double = newValue == .mm ? 25.4 : (1 / 25.4)
            for converted in [$rise, $roll, $distance, $finishedStub, $deduct, $minimumGap, $width, $centre, $riser, $gain] {
                if let value = bendLength(converted.wrappedValue, inches: oldValue == .inches) {
                    converted.wrappedValue = bendEntry(value * factor, inches: newValue == .inches)
                }
            }
        }
    }

    @ViewBuilder private var bendInputFields: some View {
        Text("ENTER JOB DIMENSIONS")
            .font(.subheadline.weight(.bold))
            .foregroundStyle(WorkbenchStyle.cyan)
        ninetyInputs
        riseInputs
    }

    @ViewBuilder private var ninetyInputs: some View {
                    if mode.startsWithNinety {
                        markPicker(mode.hasSecondNinety ? "First 90° · line up with" : "Line up the 90° with", $firstNinety)
                        if mode.hasSecondNinety {
                            markPicker("Second 90° · line up with", $secondNinety)
                        }
                        entry(mode == .gooseneck ? "Drop of open end (\(units.rawValue))" : "Finished first stub (\(units.rawValue))", id: "stub", value: $finishedStub,
                              help: mode == .gooseneck
                                ? "From the open end up to the top of the hook."
                                : "From the original short end using the verified shoe reference.")
                        if needsDeduct {
                        entry("Actual shoe deduct (\(units.rawValue))", id: "deduct", value: $deduct,
                              help: "Use your exact bender's measured or stamped deduct.")
                        if savedDeductMm > 0 {
                            Button {
                                let converter = units == .mm ? 1.0 : 25.4
                                deduct = bendEntry(savedDeductMm / converter, inches: units == .inches)
                            } label: {
                                Text("Use measured deduct · \(savedName)")
                                    .lineLimit(2)
                            }
                            .font(.caption.weight(.semibold))
                        }
                        NavigationLink("Measure / edit shoe calibration") {
                            BenderCalibrationView()
                        }
                        .font(.caption)
                        }
                        if mode == .back {
                            entry("Back-to-back distance (\(units.rawValue))",
                                  id: "width", value: $width,
                                  help: "Between the BACKS of the two finished 90s.")
                        }
                        if mode == .gooseneck {
                            entry("Hook width (\(units.rawValue))",
                                  id: "width", value: $width,
                                  help: "From the back of one leg to the back of the other.")
                            entry("Riser height · optional (\(units.rawValue))",
                                  id: "riser", value: $riser,
                                  help: "Bottom of the long leg up to the top of the hook. Gives the pipe length.")
                            entry("Measured gain per 90 · optional (\(units.rawValue))",
                                  id: "gain", value: $gain,
                                  help: "Leave blank if you have not measured it. The pipe then comes out a little long to trim.")
                        }
                    }
    }

    private var needsDeduct: Bool {
        firstNinety == .arrow || (mode.hasSecondNinety && secondNinety == .arrow)
    }

    private func markPicker(_ label: String, _ choice: Binding<NinetyMark>) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(WorkbenchStyle.text)
            Picker(label, selection: choice) {
                ForEach(NinetyMark.allCases) { mark in
                    Text(mark.rawValue).tag(mark)
                }
            }
            .pickerStyle(.segmented)
            Text(choice.wrappedValue == .star
                 ? "Full distance, no deduct. Hook AWAY from where you measured."
                 : "Deduct is subtracted. Hook TOWARD where you measured.")
                .font(.caption)
                .foregroundStyle(WorkbenchStyle.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    @ViewBuilder private var riseInputs: some View {
                    if [.offset, .rolling, .saddle3, .saddle4, .kicked90].contains(mode) {
                        entry(mode == .kicked90 ? "Kick rise (\(units.rawValue))" : "Centreline rise (\(units.rawValue))",
                              id: "rise", value: $rise,
                              help: "Measure perpendicular to the original conduit run, including clearance.")
                        if mode == .offset { Text("Box offset: measure actual centreline rise, not knockout size. 3/8–1/2 in is a common starting point; verify on scrap.").font(.caption).foregroundStyle(WorkbenchStyle.muted) }
                        if mode == .rolling {
                            entry("Sideways roll (\(units.rawValue))", id: "roll", value: $roll,
                                  help: "Horizontal shift, NOT diagonal distance.")
                        }
                        if [.offset, .rolling, .saddle4].contains(mode) {
                            entry(mode == .saddle4 ? "Near obstacle face from tape 0 (\(units.rawValue))" : "Reference distance (\(units.rawValue))",
                                  id: "distance", value: $distance,
                                  help: "Measure along the original straight conduit run from tape zero.")
                        }
                        if mode == .saddle3 {
                            entry("Obstruction CENTRE from tape 0 (\(units.rawValue))",
                                  id: "centre", value: $centre,
                                  help: "Measure to the centre, not the near edge of the obstruction.")
                            Picker("Marking method", selection: $saddleMethod) {
                                Text("Traditional notch + arrow").tag("Traditional")
                                Text("Geometry only").tag("Geometry")
                            }
                            .pickerStyle(.menu)
                        }
                        if mode == .saddle4 {
                            entry("Obstruction width (\(units.rawValue))", id: "width", value: $width,
                                  help: "Measure along the original run, including required clearance.")
                        }
                        Picker(mode == .saddle3 ? "Centre bend angle" : "Angle of each bend", selection: $angle) {
                            ForEach([10.0, 15.0, 22.5, 30.0, 45.0, 60.0], id: \.self) { a in
                                Text("\(a.formatted())°").tag(a)
                            }
                        }
                        .font(.subheadline)
                        .pickerStyle(.menu)
                        if [.offset, .rolling].contains(mode) {
                            Picker("Critical bend", selection: $farCritical) {
                                Text("Near bend").tag(false)
                                Text("Far bend").tag(true)
                            }
                            .font(.subheadline)
                            .pickerStyle(.segmented)
                        }
                    }
    }

    @ViewBuilder private func section<Content: View>(
        @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            content()
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(WorkbenchStyle.surface, in: RoundedRectangle(cornerRadius: 15))
        .overlay(RoundedRectangle(cornerRadius: 15).stroke(WorkbenchStyle.border, lineWidth: 1))
    }

    private func entry(_ label: String, id: String,
                       value: Binding<String>, help: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(WorkbenchStyle.text)
            TextField(units == .inches ? "5/8 or 27 1/2" : "Enter measurement", text: value)
                .keyboardType(units == .inches ? .default : .decimalPad)
                .textContentType(.none)
                .focused($focusedInput, equals: id)
                .font(.body.monospacedDigit())
                .padding(.horizontal, 11)
                .frame(minHeight: 46)
                .background(WorkbenchStyle.background, in: RoundedRectangle(cornerRadius: 9))
                .accessibilityLabel(label)
            Text(help)
                .font(.caption)
                .foregroundStyle(WorkbenchStyle.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func summary(_ title: String, _ value: String) -> some View {
        HStack {
            Text(title).foregroundStyle(WorkbenchStyle.muted)
            Spacer(minLength: 8)
            Text(value).foregroundStyle(WorkbenchStyle.text).bold().monospacedDigit()
        }
        .font(.subheadline)
    }

    private var datum: String {
        switch mode {
        case .stub, .back, .kicked90: "TAPE 0 = the original short end of the first 90°."
        case .gooseneck: "TAPE 0 = the OPEN end of the hook, the one that will face down."
        case .saddle3: "TAPE 0 → CENTRE of the obstruction."
        case .saddle4: "TAPE 0 → NEAR FACE of the obstruction."
        case .offset, .rolling: "TAPE 0 = one square end of the straight conduit."
        }
    }

    private var measureSteps: [String] {
        switch mode {
        case .stub:
            return ["Measure the required finished stub height.",
                    "ARROW: subtract your measured shoe deduct; the hook faces the short end.",
                    "STAR: mark the full height with no deduct; the hook faces away from the short end."]
        case .offset:
            return ["Measure along the run from tape zero to your critical-bend reference.",
                    "Measure rise UP between original and final centreline, including clearance.",
                    "Select bend angle; A and B are both measured from the same tape-zero end."]
        case .rolling:
            return ["Measure the run distance from tape zero to the reference line.",
                    "Measure rise UP and sideways roll separately — not the diagonal.",
                    "The app combines them into the true offset; bend in the required rolled plane."]
        case .back:
            return ["Measure the first finished stub from the short end; ARROW also needs your actual deduct.",
                    "Bend the first 90, then measure FROM ITS BACK for the second mark.",
                    "The second mark has a different reference, not the original tape end."]
        case .gooseneck:
            return ["Measure the drop: open end up to the top of the hook. ARROW also needs your actual deduct.",
                    "Bend the first 90, then measure the hook width FROM ITS BACK for the second mark.",
                    "Both 90s turn the SAME way. Leave the riser long and trim it last."]
        case .saddle3:
            return ["Measure from tape zero to the CENTRE of the obstruction.",
                    "Measure the perpendicular clearance rise.",
                    "Traditional centre NOTCH and outer ARROWS are shoe-method-specific."]
        case .saddle4:
            return ["Measure distance to the NEAR obstacle face, obstruction WIDTH, and clearance RISE.",
                    "Four bend centres are geometric layout points, not verified shoe alignment marks.",
                    "Use the 3D advanced bender and calibrate your shoe before fabrication."]
        case .kicked90:
            return ["Measure the first finished stub from the short end; ARROW also needs your actual deduct.",
                    "Measure kick rise perpendicular to the first bent run.",
                    "Kick rise alone cannot locate a physical kick mark; choose a measured kick datum."]
        }
    }

    private var sketchDescription: String {
        switch mode {
        case .stub: "An L-shaped conduit; tape zero is at the end of the short upright stub."
        case .offset: "Two equal bends lift the conduit from the starting line to a higher parallel line."
        case .rolling: "A two-bend offset with vertical rise and sideways horizontal roll."
        case .back: "Two opposing 90-degree bends; the second is marked from the back of the first."
        case .gooseneck: "A hook: a long riser goes up, over, and a short open end faces down."
        case .saddle3: "Three bend saddle over an obstacle, with its centre above the obstacle."
        case .saddle4: "Four bends lift a conduit over a wide obstacle and return it to the original plane."
        case .kicked90: "A 90-degree stub followed by a separate kick; the kick needs a distinct datum."
        }
    }

    private var planState: PlanState {
        let needed: [String]
        switch mode {
        case .stub: needed = [finishedStub] + (needsDeduct ? [deduct] : [])
        case .back, .gooseneck: needed = [finishedStub, width] + (needsDeduct ? [deduct] : [])
        case .kicked90: needed = [finishedStub, rise] + (needsDeduct ? [deduct] : [])
        case .offset: needed = [rise, distance]
        case .rolling: needed = [rise, roll, distance]
        case .saddle3: needed = [rise, centre]
        case .saddle4: needed = [rise, distance, width]
        }
        guard needed.allSatisfy({ !$0.trimmingCharacters(in: .whitespaces).isEmpty }) else {
            return .waiting("Enter the measured job dimensions above. Results update as you type.")
        }
        do {
            return .ready(try calculatePlan())
        } catch let error as FieldError {
            return .invalid(error.message)
        } catch {
            return .invalid("Check your measurements.")
        }
    }

    private func positive(_ input: String, label: String) throws -> Double {
        guard let value = bendLength(input, inches: units == .inches), value > 0 else {
            throw FieldError.invalid("Enter a positive \(label).")
        }
        return value
    }

    private func ninetyPosition(_ distance: Double, mark: NinetyMark, label: String) throws -> Double {
        if mark == .star { return distance }
        let takeup = try positive(deduct, label: "measured shoe deduct")
        guard distance > takeup else {
            throw FieldError.invalid("The \(label) must exceed your verified deduct for an ARROW mark.")
        }
        return distance - takeup
    }

    private func calculatePlan() throws -> BendPlan {
        let stock = units.stock
        let shoeWarning = "Marks fit within 10 ft. Confirm shoe radius, hook clearance and springback on your actual bender."
        if mode == .gooseneck { return try gooseneckPlan(stock: stock) }
        if [.stub, .back, .kicked90].contains(mode) {
            let required = try positive(finishedStub, label: "finished stub height")
            let mark = try ninetyPosition(required, mark: firstNinety, label: "stub height")
            guard mark <= stock && required <= stock else {
                throw FieldError.invalid("CALCULATION NOT POSSIBLE on one 10-ft EMT length.")
            }
            var extra = firstNinety == .star
                ? "STAR distance = full finished stub, no deduct. Hook faces AWAY from tape zero for matching shoes; the other leg lifts off the floor, so check you have room. Check the finished dimension after bending."
                : "Finished stub − verified deduct = ARROW distance. Hook faces tape zero for matching shoes. Check the finished dimension after bending."
            if mode == .back {
                let separation = try positive(width, label: "back-to-back spacing")
                guard separation <= stock else {
                    throw FieldError.invalid("Second 90 spacing exceeds one 10-ft piece.")
                }
                let second = try ninetyPosition(separation, mark: secondNinety, label: "back-to-back distance")
                extra += "\nSECOND 90 · \(secondNinety.rawValue): measure " + second.measurement(units) +
                    " from BACK of the first FINISHED 90, not the original tape zero. " +
                    (secondNinety == .star
                     ? "Hook faces remaining free end for matching shoes."
                     : "Deduct already subtracted. Hook faces the FIRST BEND for matching shoes; the first leg swings up toward you, so keep clear.")
            }
            if mode == .kicked90 {
                let height = try positive(rise, label: "kick rise")
                let run = height / tan(angle * .pi / 180)
                guard run.isFinite && run <= stock else {
                    throw FieldError.invalid("Kick geometry cannot fit within the available 10-ft stock.")
                }
                extra += "\nKick projected travel " + run.measurement(units) +
                    " at " + String(format: "%.1f", angle) +
                    "°. This is NOT a physical kick mark. Locate it from a separate measured reference."
            }
            return BendPlan(marks: [PencilMark(id: "A", distance: mark, shoeReference: firstNinety.rawValue)],
                            spacing: nil, shrink: nil, detail: extra,
                            warning: mode == .stub ? shoeWarning :
                                "Additional bends are NOT fully stock/clearance verified. Confirm developed length and shoe geometry.")
        }

        if mode == .saddle3 {
            let height = try positive(rise, label: "obstacle clearance rise")
            let obstacle = try positive(centre, label: "obstruction centre distance")
            let sideAngle = angle / 2
            let traditional = saddleMethod == "Traditional" && (angle == 30 || angle == 45)
            let spacing = height * (traditional ? (angle == 45 ? 2.5 : 3.8) : 1 / sin(sideAngle * .pi / 180))
            let shift = height * tan(sideAngle * .pi / 360)
            let b = obstacle + shift
            let points = [b-spacing, b, b+spacing]
            try validateMarks(points, stock: stock, applyShoeGap: traditional)
            return BendPlan(
                marks: zip(["A","B","C"],points).map {
                    PencilMark(id: $0.0, distance: $0.1,
                               shoeReference: traditional ? ($0.0 == "B" ? "CHECK NOTCH" : "CHECK ARROW") : "GEOMETRY ONLY")
                },
                spacing: spacing, shrink: 2 * shift,
                detail: "Centre bend " + angle.formatted() + "°, two outer bends " + sideAngle.formatted() +
                    "°. Traditional 2.5/3.8 multipliers assume manufacturer-compatible notch/arrow references.",
                warning: traditional
                    ? "Verify the exact bender supports the traditional notch/arrow method; minimum shoe clearance and physical arcs are not proven."
                    : "GEOMETRIC bend centres ONLY — not approved physical ARROW/NOTCH marks.")
        }

        if mode == .saddle4 {
            let height = try positive(rise, label: "obstacle rise")
            let near = try positive(distance, label: "near obstacle face")
            let wide = try positive(width, label: "obstruction width")
            let s = height / sin(angle * .pi / 180)
            let shrink = height * tan(angle * .pi / 360)
            let b = near + shrink
            let coords = [b-s,b,b+wide,b+wide+s]
            try validateMarks(coords, stock: stock, applyShoeGap: false)
            return BendPlan(
                marks: zip(["A","B","C","D"],coords).map { PencilMark(id: $0.0, distance: $0.1, shoeReference: "GEOMETRY ONLY") },
                spacing: s, shrink: 2 * shrink,
                detail: "Four bend-centre planning positions; the layout is two opposing offsets around the obstruction.",
                warning: "DO NOT use these geometric bend centres as physical bender marks; use verified shoe references and check the bend arcs.")
        }

        let up = try positive(rise, label: "centreline rise")
        let along = try positive(distance, label: "reference distance")
        let sideways = mode == .rolling ? try positive(roll, label: "sideways roll") : 0
        let trueOffset = hypot(up, sideways)
        let radians = angle * .pi / 180
        let spacing = trueOffset / sin(radians)
        let shrink = trueOffset * tan(radians / 2)
        let markA = farCritical ? along + shrink - spacing : along + shrink
        let markB = markA + spacing
        try validateMarks([markA, markB], stock: stock)
        let detail = farCritical
            ? "Far critical: B = reference distance + shrink; A = B − spacing."
            : "Near critical: A = reference distance + shrink; B = A + spacing."
        let clearance = minimumGap.trimmingCharacters(in: .whitespaces).isEmpty
            ? "Minimum shoe spacing is NOT VERIFIED. " + shoeWarning
            : "Minimum mark spacing checked against your input; actual shoe-head access is NOT VERIFIED. " + shoeWarning
        return BendPlan(marks: [PencilMark(id: "A", distance: markA, shoeReference: "CHECK ARROW"),
                                PencilMark(id: "B", distance: markB, shoeReference: "CHECK ARROW")],
                        spacing: spacing, shrink: shrink, detail: detail, warning: clearance)
    }

    private func optionalPositive(_ input: String, label: String) throws -> Double? {
        input.trimmingCharacters(in: .whitespaces).isEmpty ? nil : try positive(input, label: label)
    }

    /// Two 90s turning the same way. Every size is to the BACK (outside) of the bends.
    private func gooseneckPlan(stock: Double) throws -> BendPlan {
        let drop = try positive(finishedStub, label: "drop of the open end")
        let across = try positive(width, label: "hook width")
        let first = try ninetyPosition(drop, mark: firstNinety, label: "drop of the open end")
        let second = try ninetyPosition(across, mark: secondNinety, label: "hook width")
        guard drop + across < stock else {
            throw FieldError.invalid("CALCULATION NOT POSSIBLE on one 10-ft piece: the drop and hook width leave no riser.")
        }
        let height = try optionalPositive(riser, label: "riser height")
        let measuredGain = try optionalPositive(gain, label: "gain per 90")
        if let measuredGain, 2 * measuredGain >= across {
            throw FieldError.invalid("Check the gain per 90. Two gains must be less than the hook width.")
        }
        let firstStep: String = firstNinety == .star
            ? "Bend A: hook faces AWAY from the open end. Line up the STAR on A and floor-bend to 90°. The long leg swings up, so clear the space."
            : "Bend A: hook faces the open end. Line up the ARROW on A and floor-bend to 90°. The open end swings up."
        let secondStep: String = secondNinety == .star
            ? "Hook faces the long free end. Line up the STAR on B and floor-bend to 90°. The long leg swings up, so clear the space."
            : "Hook faces the FIRST BEND. Line up the ARROW on B and floor-bend to 90°. The short leg swings up toward you, so keep clear."
        let layFlat: String = firstNinety == .star ? "Lay the long leg flat on the floor" : "Keep the long leg flat on the floor"
        let steps: [String] = [
            "Tape zero is the open end. It will face DOWN when you finish. Draw a pencil stripe along the whole pipe so you can see any twist.",
            "Mark A at \(first.measurement(units)) from the open end.",
            "\(firstStep) Check: open end to the back of the bend measures \(drop.measurement(units)).",
            "\(layFlat), with the short leg pointing straight up. Mark B at \(second.measurement(units)) from the BACK of bend A, not from the open end.",
            "Bend B: start with the short leg straight up so this bend turns the SAME way. Do not roll the pipe. \(secondStep) Check: the legs are parallel and measure \(across.measurement(units)) from back to back.",
            "Turn the hook over so the open end faces down. Trim the bottom of the riser to height, then ream both ends."
        ]
        var detail = "Other bending tools: follow the maker's own marks and hook direction."
        if let height {
            // Without a measured gain the total is longer than needed, never shorter.
            let gains: Double = 2 * (measuredGain ?? 0)
            let total: Double = drop + across + height - gains
            let pipeLabel = measuredGain == nil ? "Pipe to start with, trim after" : "Pipe length from measured gain"
            detail += "\n\(pipeLabel): \(total.measurement(units))."
            detail += height > drop
                ? "\nOpen end above riser base: \((height - drop).measurement(units))."
                : "\nThe open end is not above the riser base. Raise the riser or shorten the drop."
            if total > stock {
                detail += "\nLonger than one 10-ft piece: bend the hook on one piece and couple the riser below it."
            }
        }
        var warning = "Confirm on scrap that your bender can make a hook this narrow. An open end that faces down is not by itself a weatherproof or service entrance fitting."
        if needsDeduct, let takeup = bendLength(deduct, inches: units == .inches), across < 2 * takeup {
            warning = "HOOK MAY BE TOO NARROW: it is under twice the deduct. " + warning
        }
        return BendPlan(marks: [PencilMark(id: "A", distance: first, shoeReference: firstNinety.rawValue),
                                PencilMark(id: "B", distance: second, shoeReference: "\(secondNinety.rawValue) · FROM BACK OF FIRST 90")],
                        spacing: nil, shrink: nil, detail: detail, warning: warning, steps: steps)
    }

    private func validateMarks(_ marks: [Double], stock: Double, applyShoeGap: Bool = true) throws {
        guard marks.allSatisfy({ $0.isFinite && $0 >= 0 && $0 <= stock }) else {
            throw FieldError.invalid("CALCULATION NOT POSSIBLE: a plotted mark exceeds the 10-ft stock.")
        }
        let sorted = marks.sorted()
        for idx in 1..<sorted.count where sorted[idx] - sorted[idx-1] <= 0.000001 {
            throw FieldError.invalid("BENDS TOO CLOSE: physical bend marks overlap. Increase rise or separation.")
        }
        // Geometric saddle centres are not manufacturer-approved ARROW marks.
        // Validate stock for those plans, but never claim a shoe-gap check.
        guard applyShoeGap else { return }
        if !minimumGap.trimmingCharacters(in: .whitespaces).isEmpty {
            let gap = try positive(minimumGap, label: "minimum shoe spacing")
            guard gap <= stock else {
                throw FieldError.invalid("Verified shoe spacing cannot exceed the 10-ft stock.")
            }
            for idx in 1..<sorted.count where sorted[idx] - sorted[idx-1] + 0.000001 < gap {
                throw FieldError.invalid("BENDS TOO CLOSE: marks are closer than the verified shoe spacing.")
            }
        }
    }
}

private struct BendSketch: View {
    let mode: BendMode

    var body: some View {
        GeometryReader { geometry in
            let width = geometry.size.width
            let height = geometry.size.height
            Canvas { context, _ in
                var line = Path()
                if mode == .gooseneck {
                    let left = width * 0.32, right = left + 104, top: CGFloat = 18, bend: CGFloat = 34
                    line.move(to: CGPoint(x: left, y: top + 66))
                    line.addArc(tangent1End: CGPoint(x: left, y: top), tangent2End: CGPoint(x: right, y: top), radius: bend)
                    line.addArc(tangent1End: CGPoint(x: right, y: top), tangent2End: CGPoint(x: right, y: height), radius: bend)
                    line.addLine(to: CGPoint(x: right, y: height - 12))
                } else if mode.startsWithNinety {
                    line.move(to: CGPoint(x: width * 0.27, y: 12))
                    line.addLine(to: CGPoint(x: width * 0.27, y: height * 0.74))
                    line.addLine(to: CGPoint(x: width - 14, y: height * 0.74))
                } else {
                    line.move(to: CGPoint(x: 14, y: height * 0.75))
                    line.addLine(to: CGPoint(x: width * 0.37, y: height * 0.75))
                    line.addLine(to: CGPoint(x: width * 0.64, y: height * 0.24))
                    line.addLine(to: CGPoint(x: width - 14, y: height * 0.24))
                }
                context.stroke(line, with: .color(WorkbenchStyle.cyan),
                               style: StrokeStyle(lineWidth: 10, lineCap: .round, lineJoin: .round))
                if mode == .gooseneck {
                    let left = width * 0.32
                    let letters: [(String, CGFloat)] = [("A", left - 6), ("B", left + 110)]
                    for (letter, x) in letters {
                        context.draw(Text(letter).font(.subheadline.bold()).foregroundColor(WorkbenchStyle.text),
                                     at: CGPoint(x: x, y: 18))
                    }
                }
            }
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("TAPE 0")
                    Text(mode == .gooseneck ? "Open end" : mode.startsWithNinety ? "Short end" : "Reference end")
                }
                Spacer()
                Text(mode == .gooseneck ? "Riser" : mode.startsWithNinety ? "First 90°" : (mode == .rolling ? "Rise ↑ + roll ↔" : "Rise ↑"))
            }
            .font(.caption2.bold())
            .foregroundStyle(WorkbenchStyle.text)
            .padding(10)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
        }
        .background(WorkbenchStyle.background, in: RoundedRectangle(cornerRadius: 10))
    }
}

private extension Double {
    func measurement(_ units: BendUnits) -> String {
        guard isFinite else { return "—" }
        if units == .mm {
            return "\(Int(rounded())) mm"
        }
        let sixteenths = Int((abs(self) * 16).rounded())
        let whole = sixteenths / 16
        let numerator = sixteenths % 16
        let sign = self < 0 ? "−" : ""
        if numerator == 0 { return "\(sign)\(whole) in" }
        func gcd(_ a: Int, _ b: Int) -> Int {
            var x = a, y = b
            while y != 0 { (x, y) = (y, x % y) }
            return x
        }
        let factor = gcd(numerator, 16)
        let fraction = "\(numerator / factor)/\(16 / factor)"
        return sign + (whole > 0 ? "\(whole) " : "") + fraction + " in"
    }
}
