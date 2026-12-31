import SwiftUI

private struct ElectricalTool: Identifiable {
    let id: String
    let name: String
    let description: String
    let category: String
    let terms: String
    let icon: String
    let path: String?
}

struct WorkbenchTools: View {
    /// Home shows this many of the last tools instead of the whole list.
    private let lastTools: Int?

    init(lastTools: Int? = nil) {
        self.lastTools = lastTools
    }

    /// Puts a tool first in the account's recent tools, wherever it was opened from.
    static func noteOpened(_ id: String, username: String) {
        UsageReports.toolOpened(id)
        let key = "ewb.ios.toolShortcuts.v1." + username + ".recent"
        let before = UserDefaults.standard.stringArray(forKey: key) ?? []
        UserDefaults.standard.set(Array(([id] + before.filter { $0 != id }).prefix(8)), forKey: key)
    }

    @EnvironmentObject private var account: CloudAccountSession
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @EnvironmentObject private var search: ToolSearch
    @State private var favourites: Set<String> = []
    @State private var recent: [String] = []
    @State private var project: FieldRecord?

    private let categories = ["All tools", "Installation", "Powerline & Utility", "Calculations", "Power & Protection", "Troubleshooting", "Projects", "Study & Safety", "Testing & Commissioning", "Code Reference"]
    private let legacyCalculatorViews: Set<String> = ["guided", "advanced-code"]

    // Stable identifiers match the web tool catalog and Android where tools overlap.
    private let nativeTools: [ElectricalTool] = [
        .init(id: "guided-workflows", name: "Guided Workflows (optional)", description: "Checklists for a conduit run, box or cable pull", category: "Installation", terms: "plan job checklist conduit run outlet junction cable pull", icon: "checklist", path: "/field-workflows.html"),
        .init(id: "overhead-layout", name: "Overhead Layout & Service Mast", description: "Overhead spans, clearances and service mast planning", category: "Installation", terms: "overhead pole mast guys service spacing", icon: "point.3.connected.trianglepath.dotted", path: "/overhead-layout.html"),
        .init(id: "calc-panel-load-balancing", name: "Panel Schedule & Load Balancing", description: "Visual split-phase panel and connected load estimates", category: "Calculations", terms: "panel schedule breaker tandem neutral L1 L2 kVA kW power factor service capacity", icon: "square.grid.2x2", path: "/panel-load-balancing.html"),
        .init(id: "industrial-commissioning", name: "Industrial Commissioning Worksheet", description: "Field verification and commissioning calculations", category: "Testing & Commissioning", terms: "relay CT PT instrument loop commissioning", icon: "checkmark.seal", path: "/industrial-commissioning.html"),
        .init(id: "wire-connector-selector", name: "Wire Nut & Connector Sizing", description: "Testing preview: compare wire nuts, Marrettes and lever splices", category: "Installation", terms: "wire nut wire nuts wire connector selector sizing marrette marrettes marette marets splice connector wagos wago ideal lever push in twist on wing awg stranded solid pigtail", icon: "bolt.horizontal", path: "/wire-connector-selector.html"),
        .init(id: "burial-depth", name: "Underground Burial Depth · LV & HV", description: "CEC Table 53 cover and trench-depth planning for underground cables", category: "Installation", terms: "underground cable conduit high voltage burial depth table 53 trench", icon: "arrow.down.to.line.compact", path: "/burial-depth.html"),
        .init(id: "electrician-calculator", name: "Electrician’s Calculator", description: "Offline fractional measurements, formulas and history", category: "Calculations", terms: "feet inches fractions math calculator tape history", icon: "plus.forwardslash.minus", path: "/electrician-calculator.html"),
        .init(id: "conduit-marks", name: "Conduit Bender · Field Marks", description: "Bend marks, shoe facing and simple guided steps", category: "Installation", terms: "conduit offset saddle 90 kick pipe gooseneck shepherd shepherds sheppard hook", icon: "ruler", path: "/bend-calcs.html"),
        .init(id: "bender-calibrate", name: "Calibrate a Conduit Bender", description: "Save your shoe deduct and gain", category: "Installation", terms: "shoe gain calibration", icon: "slider.horizontal.3", path: nil),
        .init(id: "fabrication", name: "Conduit Cut Length & Racks", description: "Parallel runs, gain and cut length", category: "Installation", terms: "fabrication rack", icon: "square.stack.3d.up", path: nil),
        .init(id: "conduit-fill", name: "Conduit Fill & Sizing", description: "Mixed conductor sizes, 2D cross-section and 3D bundle", category: "Calculations", terms: "conduit wire fill emt pvc raceway sizing", icon: "circle.grid.3x3.fill", path: "/conduit-fill.html"),
        .init(id: "pull-box", name: "Pull Box Dimensions", description: "Straight, angle, U-pull, multi-row entries and 3D", category: "Installation", terms: "junction box wall", icon: "square.dashed", path: "/pull-box-calcs.html"),
        .init(id: "calc-busbar", name: "Busbar & Parallel Straps", description: "Busbar ampacity, dimensions and strap counts", category: "Calculations", terms: "busbar copper aluminum number of straps", icon: "square.stack.3d.up", path: "/calculators.html?section=s4&tab=1"),
        .init(id: "calc-welders", name: "Welder Duty Cycle & Feeders", description: "Single and multiple welder worksheets", category: "Calculations", terms: "arc resistance welder 42a duty cycle", icon: "bolt.horizontal", path: "/calculators.html?section=s42&tab=0"),
        .init(id: "calc-capacitor", name: "Capacitors & Power Factor", description: "kVAR and power factor correction", category: "Calculations", terms: "reactive pf capacitor bank kvar", icon: "waveform", path: "/calculators.html?section=s26&tab=5"),
        .init(id: "conductor-drop", name: "Circuit Sizing & Voltage Drop", description: "Conductor selection, ampacity and voltage drop", category: "Calculations", terms: "cable current table d3 wire", icon: "bolt.circle", path: nil),
        .init(id: "electrical-offline", name: "Electrical Formula Tools", description: "Power, motor, transformer and voltage drop", category: "Calculations", terms: "basic formulas kw kva", icon: "function", path: nil),
        .init(id: "guided", name: "Guided CEC Worksheets", description: "Guided inputs and worked electrical solutions", category: "Calculations", terms: "cec conductor transformer motor grounding", icon: "list.number", path: "/guided-calculators.html"),
        .init(id: "service-demand", name: "Service Load Calculations", description: "Hospital, apartment, dwelling and school", category: "Calculations", terms: "demand feeder residential hotel", icon: "building.2", path: "/guided-calculators.html?tool=service"),
        .init(id: "transformer", name: "Transformer Sizing", description: "Current, ratio and protection worksheets", category: "Calculations", terms: "primary secondary kva", icon: "bolt", path: "/guided-calculators.html?tool=xfmr"),
        .init(id: "motor", name: "Motor Protection & Starter Sizing", description: "Motor fuses, breakers and overloads", category: "Calculations", terms: "flc ocpd starter fuse class hrc breaker type", icon: "gearshape", path: "/calculators.html?section=s28&tab=0"),
        .init(id: "motor-drive-select", name: "Motor Starter & Drive Selector", description: "DOL, wye–delta, soft starters, VFDs and AC/DC controls", category: "Calculations", terms: "motor starter vfd soft start capacitor dc ac", icon: "gearshape.2", path: "/motor-starter-selector.html"),
        .init(id: "advanced-code", name: "Previous Advanced CEC Shortcut", description: "Opens the unified calculator finder", category: "Calculations", terms: "legacy advanced cec", icon: "function", path: "/start.html?category=calculations"),
        .init(id: "cec-sections", name: "CEC Calculators · Find a Tool", description: "Search CEC calculations by task, then open the best worksheet", category: "Calculations", terms: "cec advanced regular guided conductor busbar welder motor transformer capacitor hospital hotel service conduit fill", icon: "magnifyingglass", path: "/start.html?category=calculations"),
        .init(id: "relay", name: "Protection & Relay Calculators", description: "CT/PT, relay pickup and instrument scaling", category: "Power & Protection", terms: "ct pt 4-20ma current transformer", icon: "waveform.path.ecg", path: nil),
        .init(id: "power", name: "Power System Analysis", description: "Per-unit and short-circuit studies", category: "Power & Protection", terms: "sequence components faults", icon: "bolt.horizontal.circle", path: "/engineering-power.html"),
        .init(id: "fault", name: "Equipment Troubleshooting", description: "Local fault diagnosis, work orders and detailed references", category: "Troubleshooting", terms: "vfd plc motor mining no start step by step faults", icon: "wrench.and.screwdriver", path: nil),
        .init(id: "jobsite", name: "Testing & Equipment Records", description: "Offline inspections, nameplates and commissioning", category: "Projects", terms: "field inspection", icon: "folder", path: nil),
        .init(id: "part-finder", name: "Find a Part", description: "Scan or photograph a part, cable, reel or screw to find what it is, its use and its manual", category: "Installation", terms: "part finder identify lookup look up scan scanner barcode bar code qr upc ean gtin label photo picture cable reel spool jacket legend part number catalogue catalog model manual data sheet datasheet spec sheet manufacturer screw screws bolt bolts nut nuts washer washers anchor anchors hardware fastener thread threaded rod tapcon robertson grade head marking what is this chatgpt ai", icon: "barcode.viewfinder", path: "/part-finder.html"),
        .init(id: "symbol-count", name: "Count Symbols on a Plan", description: "Count receptacles, lights and other symbols on a PDF or photo, then plan conduit, BX or tray routes", category: "Projects", terms: "symbol recognition detect ai takeoff blueprint pdf photo screenshot legend bx ac90 conduit routing route riser cable tray fire alarm 3d", icon: "viewfinder", path: "/plan-takeoff.html"),
        .init(id: "takeoff", name: "Drawing Takeoff", description: "Scale drawings and estimate materials", category: "Projects", terms: "blueprint measurement", icon: "ruler", path: "/field-suite.html#blueprint"),
        .init(id: "lightning-tracker", name: "Lightning Tracker", description: "Live lightning near your site, how far it is and whether it is getting closer", category: "Study & Safety", terms: "storm thunder radar satellite clouds weather map distance", icon: "cloud.bolt.rain", path: "/lightning.html?timer=app"),
        .init(id: "motor-control", name: "Motor Control Simulator", description: "Starter logic and interlocks", category: "Power & Protection", terms: "motor controls ladder", icon: "switch.2", path: "/field-suite.html#controls"),
        .init(id: "relay-trainer", name: "Relay Ladder Trainer", description: "Work relay circuits on a live ladder, then find a hidden fault", category: "Power & Protection", terms: "relay ladder logic training apprentice seal in latch reset timer float alarm two hand sequence troubleshooting", icon: "point.topleft.down.curvedto.point.bottomright.up", path: "/relay-trainer.html"),
        .init(id: "panel-designer", name: "Panel Designer", description: "Lay out breakers, feed other panels, draw the wiring and print the panel schedule", category: "Power & Protection", terms: "panelboard circuit receptacle breaker subpanel feeder schedule smoke fire alarm", icon: "rectangle.split.2x2", path: "/one-line.html?panel=new"),
        .init(id: "lighting-control", name: "Lighting Control Panels", description: "Relay, dimming, LED driver and contactor panels, their switches and wiring", category: "Power & Protection", terms: "douglas ge lutron homeworks relay contactor dali low voltage switch keypad dimmer", icon: "lightswitch.on", path: "/lighting-control.html"),
        .init(id: "one-line", name: "One-line Drawing", description: "Drag, drop and connect equipment; splitters, taps, disconnects, sizes and faults", category: "Power & Protection", terms: "sld diagram splitter trough feeder tap disconnect etap excel", icon: "point.3.connected.trianglepath.dotted", path: "/one-line.html"),
        .init(id: "code-reference", name: "Electrical Code Reference", description: "CEC/OESC rule starting points", category: "Study & Safety", terms: "cec rules section", icon: "book", path: "/field-suite.html#code"),
        .init(id: "quote", name: "Build a Job Quote", description: "Materials, labour, taxes and margins", category: "Projects", terms: "estimating contractor", icon: "doc.plaintext", path: "/field-suite.html#quote"),
        .init(id: "saved", name: "Projects & Saved Work", description: "Local project log, takeoff, account records and exports", category: "Projects", terms: "projects backup sync", icon: "icloud", path: "/account-records.html"),
        .init(id: "quiz", name: "Red Seal Daily Quiz - Offline", description: "25 practice questions with explanations", category: "Study & Safety", terms: "309a study exam practice", icon: "checklist", path: nil),
        .init(id: "safety", name: "Electrical Safety", description: "Site inspection and hazard records", category: "Study & Safety", terms: "ppe loto approach", icon: "shield.lefthalf.filled", path: nil),
        .init(id: "code-updates", name: "Code Updates & Bulletins", description: "Ontario CEC/OESC notices", category: "Study & Safety", terms: "esa news", icon: "newspaper", path: "/news.html"),
        .init(id: "ask-chatgpt", name: "Ask ChatGPT", description: "Connect your eligible ChatGPT account", category: "Study & Safety", terms: "assistant chat ai", icon: "bubble.left.and.text.bubble.right", path: nil)
    ]

    private var tools: [ElectricalTool] {
        let aliases = ["calc-voltage":"conductor-drop","calc-service":"service-demand","calc-transformer":"transformer","calc-motors":"motor","calc-drives":"motor-drive-select","calc-refrigeration":"refrigeration","calc-grounding":"grounding","calc-firepump":"fire-pump","calc-busbar":"calc-busbar","calc-welders":"calc-welders","calc-capacitor":"calc-capacitor","calc-conduit-fill":"conduit-fill","calc-box-fill":"box-fill","calc-heating":"heating","projects":"saved","commission":"jobsite","nameplates":"jobsite"]
        let groups = ["safety":"Study & Safety","installation":"Installation","utility":"Powerline & Utility","calculations":"Calculations","engineering":"Power & Protection","troubleshooting":"Troubleshooting","testing":"Testing & Commissioning","projects":"Projects","reference":"Code Reference"]
        let native = Dictionary(uniqueKeysWithValues: nativeTools.map { ($0.id,$0) })
        var shared: [ElectricalTool] = []
        if let url=Bundle.main.url(forResource:"tool-directory",withExtension:"json"), let data=try? Data(contentsOf:url),
           let rows=(try? JSONSerialization.jsonObject(with:data)) as? [[String:Any]] {
            for row in rows {
                guard let id=row["id"] as? String, let name=row["name"] as? String, let path=row["path"] as? String else { continue }
                if let existing=native[aliases[id] ?? id] {
                    // The app's own entry keeps its name and also answers to the shared search words.
                    shared.append(ElectricalTool(id:existing.id,name:existing.name,description:existing.description,category:existing.category,
                        terms:existing.terms + " " + (row["keywords"] as? String ?? ""),icon:existing.icon,path:existing.path))
                    continue
                }
                shared.append(ElectricalTool(id:id,name:name,description:row["description"] as? String ?? "",
                    category:groups[row["category"] as? String ?? ""] ?? "Calculations",
                    terms:row["keywords"] as? String ?? "",icon:row["category"] as? String == "utility" ? "bolt.horizontal" : "function",path:path))
            }
        }
        var seen=Set<String>()
        let candidates = (shared+nativeTools).filter { !["guided","advanced-code","cec-sections"].contains($0.id) && seen.insert($0.id).inserted }
        if AppStorePolicy.enabled {
            let nativeIDs: Set<String> = ["conduit-marks","bender-calibrate","fabrication","pull-box","conductor-drop","electrical-offline","relay","fault","jobsite","saved","quiz","safety"]
            return candidates.filter { nativeIDs.contains($0.id) || $0.path.map(AppStorePolicy.listsTool) == true }
        }
        return candidates
    }

    private var searchText: String { search.text }
    private var category: String { search.category }
    private var showAll: Bool { search.showAll }
    private var prefix: String { "ewb.ios.toolShortcuts.v1." + account.username }
    private var matched: [ElectricalTool] {
        let words = searchText.lowercased().split(whereSeparator: \.isWhitespace).map(String.init)
        return tools.filter { tool in
            (category == "All tools" || category == tool.category) &&
            (!legacyCalculatorViews.contains(tool.id) || favourites.contains(tool.id)) &&
            words.allSatisfy { term in
                (tool.name + " " + tool.description + " " + tool.terms).lowercased().contains(term)
            }
        }.sorted {
            let lf = favourites.contains($0.id), rf = favourites.contains($1.id)
            if lf != rf { return lf }
            return $0.name < $1.name
        }
    }
    private var pinned: [ElectricalTool] {
        tools.filter { favourites.contains($0.id) }.sorted { $0.name < $1.name }
    }
    private var recentTools: [ElectricalTool] {
        recent.compactMap { id in tools.first { $0.id == id } }.filter { !favourites.contains($0.id) }.prefix(4).map { $0 }
    }

    private var compact: Bool {
        searchText.isEmpty && category == "All tools" && !showAll
    }
    private var quickTools: [ElectricalTool] {
        ["conduit-marks","conductor-drop","pull-box","wire-connector-selector","conduit-fill","strut-rack"].compactMap { id in
            tools.first { $0.id == id }
        }
    }

    var body: some View {
        if let lastTools {
            resume(lastTools)
        } else {
            directory
        }
    }

    @ViewBuilder
    private func resume(_ count: Int) -> some View {
        let last = recent.compactMap { id in tools.first { $0.id == id } }.prefix(project == nil ? count : count - 1)
        VStack(alignment: .leading, spacing: 10) {
            if !last.isEmpty || project != nil {
                SectionLine(name: "Pick up where you left off")
                ForEach(Array(last)) { tool in
                    NavigationLink {
                        destination(for: tool).onAppear { markOpened(tool.id) }
                    } label: {
                        resumeCard(icon: tool.icon, title: tool.name, detail: tool.category)
                    }
                    .buttonStyle(.plain)
                }
                if let project {
                    NavigationLink {
                        UnifiedProjectsView()
                    } label: {
                        resumeCard(icon: "folder", title: project.title,
                                   detail: "Project, saved " + project.created.formatted(.dateTime.month(.wide).day()))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .onAppear(perform: loadPreferences)
        .onChange(of: account.username) { _, _ in loadPreferences() }
        .onReceive(NotificationCenter.default.publisher(for: .ewbAccountSyncUpdated)) { _ in loadPreferences() }
    }

    private func resumeCard(icon: String, title: String, detail: String) -> some View {
        HStack(spacing: 12) {
            ToolTile(icon: icon, size: 36)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(WorkbenchStyle.text)
                Text(detail).font(.caption).foregroundStyle(WorkbenchStyle.muted)
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(WorkbenchStyle.surface, in: RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(WorkbenchStyle.border, lineWidth: 1))
        .accessibilityElement(children: .combine)
    }

    private var directory: some View {
        List {
            Section {
                Picker("Tool category", selection: $search.category) {
                    ForEach(categories, id: \.self) { Text($0).tag($0) }
                }
                .pickerStyle(.menu)
            } header: {
                Text("Browse")
            }
            if compact {
                Section("Quick tools") {
                    LazyVGrid(columns: ShortcutColumns.fitting(dynamicTypeSize), spacing: 8) {
                        ForEach(quickTools) { tool in
                            NavigationLink {
                                destination(for: tool).onAppear { markOpened(tool.id) }
                            } label: {
                                VStack(spacing: 6) {
                                    ToolTile(icon: tool.icon)
                                    Text(tool.name).font(.caption.weight(.semibold)).multilineTextAlignment(.center)
                                }.frame(maxWidth: .infinity, minHeight: 72)
                            }.buttonStyle(.plain)
                        }
                    }
                    Button("Show all tools") { search.showAll = true }
                }
            }
            if searchText.isEmpty && category == "All tools" {
                Section("Favourites") {
                    if pinned.isEmpty {
                        Text("Tap the star beside a tool to pin it here.")
                            .foregroundStyle(WorkbenchStyle.muted)
                    } else {
                        ForEach(compact ? Array(pinned.prefix(3)) : pinned) { taskRow($0) }
                    }
                }
                // Only above the quick tools: in the full list it would push the list down each time a tool is opened.
                if compact && !recentTools.isEmpty {
                    Section {
                        ForEach(Array(recentTools.prefix(1))) { taskRow($0) }
                        Button("Clear recent tools") {
                            recent = []
                            UserDefaults.standard.removeObject(forKey: prefix + ".recent")
                        }
                    } header: { Text("Recently opened") }
                }
            }
            if !compact {
            Section(searchText.isEmpty ? "All available tools" : "Search results") {
                if matched.isEmpty {
                    HStack(spacing: 14) {
                        OpenSwitch()
                        Text("No matching tools. Try another word or select All tools.")
                    }
                } else {
                    ForEach(matched.filter { tool in !searchText.isEmpty || category != "All tools" || !favourites.contains(tool.id) }) { tool in taskRow(tool) }
                }
            }
            if searchText.isEmpty && category == "All tools" { Button("Show quick tools") { search.showAll = false } }
            }
            Section {
                Text("Stars and recent-tool shortcuts are saved on this device for the current account. They do not synchronize project records. Confirm the applicable CEC/OESC and equipment data before field use.")
                    .font(.footnote)
                    .foregroundStyle(WorkbenchStyle.muted)
            }
        }
        .searchable(text: $search.text, prompt: "Motor fuse, offset bend, voltage drop")
        .scrollContentBackground(.hidden)
        .background(WorkbenchStyle.background)
        .navigationTitle("Tools")
        .onAppear(perform: loadPreferences)
        .onChange(of: account.username) { _, _ in loadPreferences() }
    }

    @ViewBuilder
    private func taskRow(_ tool: ElectricalTool) -> some View {
        HStack(spacing: 8) {
            NavigationLink {
                destination(for: tool).onAppear { markOpened(tool.id) }
            } label: {
                HStack(spacing: 12) {
                    ToolTile(icon: tool.icon, size: 36)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(tool.name).font(.subheadline.weight(.semibold))
                        Text(tool.description).font(.caption)
                            .foregroundStyle(WorkbenchStyle.muted)
                    }
                }
                .padding(.vertical, 5)
            }
            Button {
                toggleFavourite(tool.id)
            } label: {
                Image(systemName: favourites.contains(tool.id) ? "star.fill" : "star")
                    .foregroundStyle(favourites.contains(tool.id) ? WorkbenchStyle.mark : WorkbenchStyle.muted)
                    .frame(minWidth: 44, minHeight: 44)
            }
            .buttonStyle(.borderless)
            .accessibilityLabel(favourites.contains(tool.id) ? "Remove \(tool.name) from favourites" : "Add \(tool.name) to favourites")
        }
    }

    @ViewBuilder
    private func destination(for tool: ElectricalTool) -> some View {
        switch tool.id {
        case "conduit-marks": PortalScreen(title: "Conduit Bender", path: "/bend-calcs.html")
        case "bender-calibrate": BenderCalibrationView()
        case "fabrication": FabricationView()
        case "pull-box": PortalScreen(title: "Pull Box Dimensions", path: "/pull-box-calcs.html")
        case "conductor-drop":
            FeatureGate(feature: "ELECTRICAL_CALCULATORS", title: tool.name) { UnifiedCircuitSizingView() }
        case "electrical-offline":
            FeatureGate(feature: "ELECTRICAL_CALCULATORS", title: tool.name) { OfflinePowerCalculatorsView() }
        case "relay":
            FeatureGate(feature: "ELECTRICAL_CALCULATORS", title: tool.name) { IndustrialFieldView() }
        case "fault": TroubleshootingOfflineView()
        case "jobsite": NativeWorkspacesView()
        case "saved": UnifiedProjectsView()
        case "quiz": PracticeQuizView()
        case "safety": NativeSafetyWorkspaceView()
        case "ask-chatgpt":
            FeatureGate(feature: "ASK_CHATGPT", title: tool.name) { NativeChatGPTWorkspaceView() }
        case "power":
            FeatureGate(feature: "ENGINEERING_POWER_SYSTEMS", title: tool.name) {
                PortalScreen(title: tool.name, path: tool.path ?? "/engineering-power.html")
            }
        default:
            PortalScreen(title: tool.name, path: tool.path ?? "/portal.html")
        }
    }

    private func loadPreferences() {
        let aliases = ["fault-offline":"fault","guided":"conductor-drop","advanced-code":"conductor-drop","cec-sections":"conductor-drop","splitter-planner":"one-line","fuse-type":"motor","calc-fuse-type":"motor"]
        favourites = Set((UserDefaults.standard.stringArray(forKey: prefix + ".favourites") ?? []).map { aliases[$0] ?? $0 })
        recent = (UserDefaults.standard.stringArray(forKey: prefix + ".recent") ?? []).map { aliases[$0] ?? $0 }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        project = NativeFieldRecordStore.lastProject(account.username)
    }

    private func toggleFavourite(_ id: String) {
        if favourites.contains(id) { favourites.remove(id) } else { favourites.insert(id) }
        UserDefaults.standard.set(Array(favourites), forKey: prefix + ".favourites")
    }

    private func markOpened(_ id: String) {
        Self.noteOpened(id, username: account.username)
        recent = Array(([id] + recent.filter { $0 != id }).prefix(8))
    }
}
