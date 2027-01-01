namespace Workbench.WindowsPreview;

// Query and Fragment are exact, reviewed values (or empty). Page alone identifies the packaged file.
public sealed record Tool(string Id, string Name, string Description, string Page, string Category, string Query = "", string Fragment = "")
{
    public string Route => Page + Query + Fragment;
    public bool IsDesktopPage => PreviewPolicy.DesktopPages.Contains(Page);
}

// Local worksheet routes. This policy is NOT an entitlement implementation: online features are
// authorized by the existing portal, never here. See OnlinePolicy for the signed-in workspace.
public static class PreviewPolicy
{
    public const string Origin = "https://ewb-preview.invalid";
    public static readonly IReadOnlyList<Tool> Tools = Array.AsReadOnly(new[] {
        new Tool("electrician-calculator", "Electrician’s Calculator", "Fractions, tape measurements and quick formulas", "electrician-calculator.html", "Calculations"),
        new Tool("conduit-marks", "Bend conduit", "Bend diagrams, shoe orientation and field marks", "bend-calcs.html", "Installation"),
        new Tool("calc-voltage", "Size a circuit", "Ampacity, voltage drop and circuit review", "circuit-sizing.html", "Calculations"),
        new Tool("pull-box", "Size a pull box", "Straight, angle, U-pull and back-wall layouts", "pull-box-calcs.html", "Installation"),
        new Tool("calc-box-fill", "Box fill", "Interactive box and conductor quantities", "box-fill.html", "Calculations"),
        new Tool("calc-conduit-fill", "Conduit fill", "Conductor groups and cross-section visual", "conduit-fill.html", "Calculations"),
        new Tool("cable-tray-planner", "Cable tray", "Tray lengths, support stations and fittings", "cable-tray-planner.html", "Installation"),
        new Tool("generator-install", "Install a standby generator", "Loads, transfer switch, neutral, clearances, every step and a material list", "generator-install.html", "Installation"),
        new Tool("transformer-install", "Install a transformer", "Every step for your connection: placing, wiring, grounding, testing and turning on", "transformer-install.html", "Installation"),
        new Tool("wire-connector-selector", "Wire connectors", "Review splice combinations and catalogue limits", "wire-connector-selector.html", "Installation"),
        new Tool("bender-calibrate", "Calibrate a bender", "Measured shoe deduct and gain", "bender-calibration.html", "Installation"),
        new Tool("strut-rack", "3D strut rack builder", "Proposed rack layout, cut list, stock and hardware allowance", "strut-rack-builder.html", "Installation"),
        new Tool("calc-soil-resistivity", "Soil resistivity", "Apparent resistivity and two-direction survey", "soil-resistivity.html", "Calculations"),
        new Tool("termination-torque", "Termination torque", "Convert a verified source torque between units", "termination-torque.html", "Installation"),
        new Tool("burial-depth", "Underground burial planning", "Low/high-voltage cover reference and trench geometry", "burial-depth.html", "Installation"),
        new Tool("service-mast", "Service mast planner", "Service entrance geometry, schematic and preliminary materials", "service-mast-planner.html", "Installation"),
        new Tool("overhead-line-layout", "Overhead line layout", "Pole span, deflection and guy geometry", "overhead-layout.html", "Powerline and utility"),
        new Tool("conductor-weight", "Conductor Weight and Hoist Load", "Weight carried by a pole, crossarm or hoist from the two spans beside it", "conductor-weight.html", "Powerline and utility"),
        new Tool("sag-tension", "Sag and Line Tension", "Line tension, support pull, ruling span, clearance, and sag change with temperature, ice and wind", "sag-tension.html", "Powerline and utility"),
        new Tool("pole-guy-loading", "Pole Pull and Guy Tension", "Angle and dead-end pull on a pole, with guy tension, anchor load and down force", "pole-guy.html", "Powerline and utility"),
        new Tool("substation-grounding", "Substation Grounding and Bonding", "Ground grid, fence and gates, switch handle and mat, and equipment connections", "grounding-bonding.html", "Powerline and utility", "?task=grid"),
        new Tool("transformer-taps", "Transformer Tap Selector", "See the secondary voltage at every tap and which tap is closest", "transformer-taps.html", "Powerline and utility"),
        new Tool("transformer-connections", "Transformer Connections and Banking", "Join bushings, bank three units or parallel two, and see voltages, polarity and faults", "transformer-connections.html", "Powerline and utility"),
        new Tool("service-voltage-feasibility", "Service Voltage Feasibility", "Compare voltages from 120/240 V to 44 kV for a load, feeder and distance", "service-voltage.html", "Powerline and utility"),
        new Tool("calc-transformer", "Transformer sizing", "Currents, protection arithmetic, ratio and fault-current worksheet", "guided-calculators.html", "Calculations", "?tool=xfmr"),
        new Tool("calc-service", "Service demand", "House, apartment, school, hospital and other buildings, with the demand rule applied", "guided-calculators.html", "Calculations", "?tool=service"),
        new Tool("calc-grounding", "Grounding and bonding", "Size service, equipment and transformer bonds, and check ground rods and plates", "grounding-bonding.html", "Calculations"),
        new Tool("calc-fuse-type", "Fuse and breaker type", "Which fuse class or breaker type to use, with a picture of each", "fuse-selector.html", "Calculations"),
        new Tool("calc-neutral", "Neutral sizing", "Split-phase and three-phase vector neutral current", "guided-calculators.html", "Calculations", "?tool=neutral"),
        new Tool("calc-refrigeration", "Refrigeration motors", "Wire, breaker, tap and disconnect for compressors", "calculators.html", "Calculations", "?section=s28&tab=5"),
        new Tool("calc-lighting", "Lighting circuits", "How many circuits your lights need, and the disconnect that feeds them", "advanced-calculations.html", "Calculations", "?tool=lighting&focus=lights"),
        new Tool("calc-firepump", "Fire pump circuit", "Conductor arithmetic and locked-rotor review", "guided-calculators.html", "Calculations", "?tool=firepump"),
        new Tool("calc-firealarm", "Fire alarm and security circuits", "Horn circuits, batteries, faults, house smoke and CO alarms, and security panels", "fire-alarm.html", "Calculations"),
        new Tool("standby-generator", "Standby generator and ATS", "Generator, transfer switch and motor starting", "power-design.html", "Power design", "", "#generator"),
        new Tool("bare-busbar-review", "Bare busbar review", "Busbar ampacity with 2D and 3D views", "power-design.html", "Power design", "", "#bar"),
        new Tool("termination-temperature", "Termination temperature", "Marked or default Rule 4-006 temperature basis", "power-design.html", "Power design", "", "#termination-review"),
        new Tool("bonding-lookup-basis", "Bonding conductor lookup", "Rule 10-616 current basis for Table 16", "power-design.html", "Power design", "", "#bond"),
        new Tool("continuous-load-limit", "Continuous load limit", "Device and conductor limits under Rule 8-104", "power-design.html", "Power design", "", "#continuous-load"),
        new Tool("ontario-service-capacity", "Service capacity and EV charging", "Existing and added demand with managed charging", "power-design.html", "Power design", "", "#service"),
        new Tool("full-path-voltage-drop", "Full-path voltage drop", "Feeder and branch voltage drop together", "power-design.html", "Power design", "", "#drop"),
        new Tool("calc-drives", "Motor starter and drive selector", "DOL, wye-delta, soft starter, VFD and DC options", "motor-starter-selector.html", "Calculations"),
        new Tool("calc-existing-service-capacity", "Existing service and panel capacity", "Interval readings and spare capacity", "existing-service-capacity.html", "Calculations"),
        new Tool("calc-panel-load-balancing", "Panel schedule and load balancing", "120/240 V breaker layout, line currents and capacity", "panel-load-balancing.html", "Calculations"),
        new Tool("lightning-tracker", "Lightning tracker", "Live lightning map, distance to your site, alarm and stand-down timer", "lightning.html", "Study, safety and career"),
        new Tool("equipment-checks", "Equipment pre-use checks", "Dated checklists for harnesses, lanyards, lifelines, forklifts, skid steers and lifts", "equipment-checks.html", "Study, safety and career"),
        new Tool("health-safety", "Health and safety", "Draft working-at-heights inspections and hazard planning", "health-safety.html", "Study, safety and career"),
        new Tool("worker-timesheets", "Timesheets and pay review", "Hours, expected pay and local export", "worker-timesheets.html", "Projects and estimating"),
        new Tool("calc-heating", "Electric heating", "Heating and continuous load worksheet", "advanced-calculations.html", "Calculations", "?tool=hvac&focus=heating"),
        new Tool("splitter-planner", "Splitters, taps and disconnects", "One feeder to a mix of motors, welders, transformers and panels", "splitter-planner.html", "Installation"),
        new Tool("complete-circuit", "Complete circuit", "Fuse or breaker, wire, voltage drop, conduit and fault current together", "complete-circuit.html", "Installation"),
        new Tool("lighting-control", "Lighting control panels", "Relay, dimming, LED driver and contactor panels, their switches and wiring", "lighting-control.html", "Installation"),
        new Tool("home-circuits", "EV charger and hot tub circuits", "Breaker, wire, voltage drop, room on the service and placement checks", "home-circuits.html", "Installation"),
        new Tool("part-finder", "Find a part", "Scan or photograph a part, cable, reel or screw to find what it is, its use and its manual", "part-finder.html", "Installation"),
        new Tool("hardware-lookup", "Part names and pictures", "Type what the boss called it and see what the part looks like", "hardware-lookup.html", "Installation"),
        new Tool("receptacle-selector", "Pick a receptacle", "Which receptacle fits the job, with a picture of every slot shape, plug and special type", "receptacle-selector.html", "Installation"),
        new Tool("receptacle-installation", "Receptacle planner", "Dwelling room, hallway and kitchen outlet layout", "receptacle-planner.html", "Installation"),
        new Tool("relay", "Protection and relay calculators", "CT and PT ratios, relay pickup and 4-20 mA", "industrial-commissioning.html", "Engineering and testing"),
        new Tool("fault", "Equipment troubleshooting", "Diagnostic guides for motors, drives, PLCs and relays", "troubleshooting-kb.html", "Engineering and testing"),
        new Tool("relay-trainer", "Relay ladder trainer", "Work relay circuits on a live ladder, then find a hidden fault", "relay-trainer.html", "Engineering and testing"),
        new Tool("motor-control", "Motor control simulator", "Starter logic, interlocks and timers", "field-suite.html", "Engineering and testing", "", "#controls"),
        new Tool("panel-designer", "Panel Designer", "Lay out breakers, feed other panels, draw the wiring and print the panel schedule", "one-line.html", "Engineering and testing", "?panel=new"),
        new Tool("one-line", "One-line drawing", "One-lines with switchgear and MCCs; load flow, faults, coordination and ETAP Excel files", "one-line.html", "Engineering and testing"),
        new Tool("commission", "Testing and commissioning", "Measurements, sign-off and inspection details", "field-suite.html", "Engineering and testing", "", "#commission"),
        new Tool("nameplates", "Equipment nameplates", "Record equipment ratings with a photo", "field-suite.html", "Engineering and testing", "", "#capture"),
        new Tool("projects", "Projects and saved work", "Create projects and review saved records", "field-suite.html", "Projects and estimating", "", "#projects"),
        new Tool("symbol-count", "Count symbols on a plan", "Count receptacles, lights and other symbols on a PDF or picture, then plan BX or conduit runs", "plan-takeoff.html", "Projects and estimating"),
        new Tool("takeoff", "Drawing takeoff", "Set a scale, measure runs and count material", "field-suite.html", "Projects and estimating", "", "#blueprint"),
        new Tool("quote", "Build a job quote", "Materials, labour, markup and tax", "field-suite.html", "Projects and estimating", "", "#quote"),
        new Tool("code-reference", "Electrical code reference", "CEC and OESC rule starting points", "field-suite.html", "Study, safety and career", "", "#code"),
        new Tool("study-centre", "Study centre", "Daily quiz, 309A exam simulator, formulas and rule navigator", "study-centre.html", "Study, safety and career"),
        new Tool("electrical-safety", "Electrical safety", "Lightning, PPE, hazards, gloves and equipment records", "electrical-safety.html", "Study, safety and career"),
        new Tool("trade-career", "Trade hours and career", "Hours log, credential expiry and wage calculator", "trade-career.html", "Study, safety and career"),
        new Tool("job-records", "Job records and field checks", "Test sheets, inspections, fault current and backups", "job-records.html", "Projects and estimating"),
        new Tool("panel-schedule", "Panel schedule", "Circuits, phase totals, balancing and CSV export", "design-desk.html", "Calculations", "", "#panel"),
        new Tool("transformer-from-loads", "Transformer from connected loads", "Add up loads, demand and spare, then pick a common size", "transformer-loads.html", "Calculations"),
        new Tool("power-quality", "Harmonics, high current and low voltage", "Read a harmonic meter, and find out why current is high or voltage is low", "power-quality.html", "Engineering and testing"),
        new Tool("unit-conversions", "Unit conversions and current", "Length, wire area, torque, power, temperature and more, plus amps from kVA or kW", "unit-conversions.html", "Calculations"),
        new Tool("calculation-report", "Calculation report", "One printable report from your saved records", "calculation-report.html", "Projects and estimating"),
        new Tool("guided-ampacity", "Guided conductor ampacity", "Worked solution with derating and breaker checks", "guided-worksheets.html", "Study, safety and career", "", "#ampacity"),
        new Tool("guided-voltage-drop", "Guided conductor and voltage drop", "Pick a size that passes both checks, step by step", "guided-worksheets.html", "Study, safety and career", "", "#drop"),
        new Tool("guided-d3", "Table D3 and K factor", "Solve for length, circular mils, K or voltage drop", "guided-worksheets.html", "Study, safety and career", "", "#d3"),
        new Tool("guided-motor-tap", "Guided motor tap", "Rule 28-110 splitter and feeder tap study worksheet", "guided-worksheets.html", "Study, safety and career", "", "#tap"),
        new Tool("saved-records", "Saved records and JavaFX import", "View, export, back up, restore or import records", "job-records.html", "Projects and estimating", "", "#saved"),
        new Tool("code-updates", "Code updates and bulletins", "Ontario electrical code news. Needs internet", "news.html", "Study, safety and career"),
        new Tool("calc-motors", "Motor protection and overload", "Wire, fuse or breaker, overload, tap and disconnect", "calculators.html", "CEC calculators", "?section=s28&tab=0"),
        new Tool("calc-multi-motor", "Multiple motor feeder", "Several motors on one splitter, with a tap length for each", "calculators.html", "CEC calculators", "?section=s28&tab=2"),
        new Tool("calc-tap", "Splitter and disconnects", "Splitter supply, tap wire and disconnect for a panel, receptacle or other load", "calculators.html", "CEC calculators", "?section=s14&tab=0"),
        new Tool("calc-welders", "Welder duty cycle and feeder", "Wire, protection, tap and disconnect, single or grouped", "calculators.html", "CEC calculators", "?section=s42&tab=0"),
        new Tool("calc-capacitor", "Capacitors and power factor", "Correction size, conductors and protection", "calculators.html", "CEC calculators", "?section=s26&tab=5"),
        new Tool("calc-busbar", "Busbar sizing and straps", "Current density and parallel bars", "calculators.html", "CEC calculators", "?section=s4&tab=1"),
        new Tool("calc-supports", "Conduit and cable supports", "Support and strap spacing", "calculators.html", "CEC calculators", "?section=s12&tab=5"),
        new Tool("calc-class-circuits", "Class 1 and Class 2 circuits", "Low-voltage source and conductor checks", "calculators.html", "CEC calculators", "?section=s16&tab=0"),
        new Tool("calc-patient-care", "Patient care and isolated systems", "Section 24 study worksheets", "calculators.html", "CEC calculators", "?section=s24&tab=0"),
        new Tool("cec-transformer", "Dry, medium and high-voltage transformers", "Section 26 transformer worksheets", "calculators.html", "CEC calculators", "?section=s26&tab=1")
    });
    // Opened in the online workspace. The portal checks sign-in and plan for every page.
    public static readonly IReadOnlyList<Tool> OnlineTools = Array.AsReadOnly(new[] {
        new Tool("power", "Power system analysis", "Per-unit, sequence components and short-circuit studies", "engineering-power.html", "Online workspace"),
        new Tool("installation-route-planner", "Plan a conduit run", "Compare measured routes and estimate materials", "installation-route.html", "Online workspace"),
        new Tool("online-home", "Workbench portal", "Your plan, profile, password and business team", "portal.html", "Online workspace"),
        new Tool("project-calculations", "Project calculation history", "Saved calculations and their revisions", "project-calculations.html", "Online workspace"),
        new Tool("account-records", "Account records and export", "Review synced records and conflicts", "account-records.html", "Online workspace"),
        new Tool("trade-credentials", "Credential vault", "Encrypted certificate storage", "trade-credentials.html", "Online workspace"),
        new Tool("ask-chatgpt", "Ask ChatGPT", "Use your own ChatGPT account", "chatgpt.html", "Online workspace"),
        new Tool("field-operations", "Field operations and assignments", "Business plan crews and work orders", "field-operations.html", "Online workspace"),
        new Tool("system-designer", "Enterprise system designer", "Business plan distribution design", "enterprise-system-designer.html", "Online workspace"),
        new Tool("field-workflows", "Guided field workflows", "Optional job checklists", "field-workflows.html", "Online workspace")
    });
    // Folded into another tool. The page still opens from a link, but the launcher, search and favourites show the tool that replaced it.
    public static readonly IReadOnlyDictionary<string, string> Folded = new Dictionary<string, string> { ["splitter-planner"] = "one-line", ["calc-fuse-type"] = "calc-motors", ["guided-motor-tap"] = "calc-motors" };
    public static readonly IReadOnlyList<Tool> AllTools = Array.AsReadOnly(Tools.Where(t => !Folded.ContainsKey(t.Id)).Concat(OnlineTools).ToArray());
    // Written for this app (Pages/). Everything else in Assets is the portal file, unchanged.
    public static readonly IReadOnlySet<string> DesktopPages = new HashSet<string>(new[] {
        "study-centre.html", "electrical-safety.html", "trade-career.html", "job-records.html", "design-desk.html", "guided-worksheets.html", "desktop-pages.css", "desktop-pages.js",
        "question-bank.js"
    }, StringComparer.Ordinal);
    public static readonly IReadOnlySet<string> Assets = new HashSet<string>(new[] {
        "drawing-read.js", "drawing-read.css", "drawing-read-engine.js", "text-reader.js", "text-reader-core.js", "text-reader-english.js", "plan-takeoff.html", "plan-takeoff.css", "plan-takeoff.js", "plan-takeoff-engine.js", "plan-route.js", "plan-route-engine.js", "plan-route-3d.js", "plan-route-pdf.js", "plan-route-sample.js", "plan-route-walk.js", "plan-circuits.js", "one-line-plan.js", "pdf-reader.js", "pdf-reader-worker.js", "pdf-reader-jbig2.js", "pdf-reader-jpeg2000.js",
        "offline-calculators.js", "one-line.html", "one-line.css", "one-line.js", "one-line-engine.js", "one-line-studies.js", "one-line-reports.js", "one-line-exchange.js", "one-line-etap.js", "one-line-panels.js", "one-line-takeoff.js", "one-line-standby.js", "one-line-branch.js", "one-line-rules.js", "one-line-model.js", "one-line-schedule.js", "one-line-panel-designer.js", "one-line-panel-designer.css", "ai-assist.js", "calculation-flag.js", "ai-assist-engine.js", "ai-assist-tools.js", "ai-assist-workflows.js", "electrician-calculator.html", "bend-calcs.html", "bender-calibration.html", "pull-box-calcs.html", "suggested-parts.js", "box-fill.html",
        "conduit-fill.html", "cable-tray-planner.html", "circuit-sizing.html", "wire-connector-selector.html", "circuit-visual.html",
        "workbench-theme.js", "readable-daylight.css", "workbench-themes.css", "calculation-results.css", "project-calculation-records.js",
        "bend-view-3d.js", "field-workflow-return.js", "electrical-assistant-bend-draft.js", "account-sync.js", "electrical-assistant-design-drafts.js",
        "box-fill-engine.js", "electrical-assistant-wire-groups.js", "box-fill-field.js", "electrical-assistant-box-draft.js",
        "electrical-assistant-fill-draft.js", "cable-tray-math.js", "cable-tray-planner.js", "circuit-review-math.js", "circuit-project-print.js",
        "circuit-project-archive.js", "wire-connector-selector.js", "strut-rack-builder.html", "strut-rack-math.js", "strut-rack-builder.js",
        "soil-resistivity.html", "soil-resistivity.js", "termination-torque.html", "termination-torque.js", "burial-depth.html",
        "burial-depth.js", "burial-depth-math.js", "underground-appendix.js", "service-mast-planner.html", "overhead-layout.html",
        "overhead-layout-math.js", "overhead-layout.js", "installation-planner-math.js", "installation-planner-view.js", "guided-calculators.html",
        "calculation-results.js", "calculation-status.js", "worksheet-visuals.js", "worksheet-actions.js", "electrical-assistant-transformer-apply.js", "power-design.html",
        "power-design.css", "power-design.js", "motor-starter-selector.html", "motor-drive-selector.js", "equipment-visual.js",
        "existing-service-capacity.html", "advanced-calculations.html", "receptacle-planner.html", "hardware-lookup.html", "hardware-lookup.js", "hardware-data.js", "hardware-art.js", "receptacle-selector.html", "receptacle-selector.js", "receptacle-data.js", "part-finder.html", "part-finder.js", "part-finder-engine.js", "barcode-reader-core.js", "industrial-commissioning.html",
        "industrial-commissioning-math.js", "troubleshooting-kb.html", "field-suite.html", "news.html", "calculators.html",
        "utility-math.js", "utility-tools.js", "utility-tools.css", "conductor-weight.html", "sag-tension.html", "pole-guy.html", "grounding-bonding.html", "grounding-bonding.js", "grounding-math.js", "fire-alarm.html", "fire-alarm.js", "fire-alarm-math.js", "fuse-selector.html", "fuse-selector.js", "fuse-math.js", "device-viewer.js", "transformer-taps.html", "generator-install.html", "generator-install.js", "generator-install-engine.js", "transformer-install.html", "transformer-install-engine.js", "transformer-install.js", "transformer-connections.html", "service-voltage.html", "unit-conversions.html", "unit-conversions.js", "power-quality.html", "power-quality.css", "power-quality.js",
        "calc-engine.js", "calc-modules.js", "complete-circuit.html", "complete-circuit.js", "splitter-planner.html", "splitter-planner.js", "splitter-link.js", "lighting-control.html", "lighting-control.js", "lighting-control-math.js", "lighting-control.css", "lighting-wiring.js", "relay-trainer.html", "relay-trainer.js", "relay-trainer-engine.js", "relay-trainer.css", "home-circuits.html", "home-circuits.js", "transformer-loads.html", "transformer-loads.js", "calculation-report.html", "calculation-report.js", "saved-records.js", "saved-records.css", "worksheet-keep.js", 
        "panel-load-balancing.html", "health-safety.html", "health-safety.js", "health-safety-math.js", "lightning.html", "lightning.js", "lightning-math.js", "equipment-checks.html", "equipment-checks.js", "worker-timesheets.html", "worker-timesheet.js",
        "study-centre.html", "electrical-safety.html", "trade-career.html", "job-records.html", "design-desk.html", "guided-worksheets.html", "desktop-pages.css", "desktop-pages.js",
        "question-bank.js"
    }, StringComparer.Ordinal);

    public static string? AssetName(string? raw)
    {
        if (raw is null || !raw.StartsWith(Origin + "/", StringComparison.Ordinal) || !Uri.TryCreate(raw, UriKind.Absolute, out var uri)) return null;
        if (uri.Scheme != "https" || uri.Host != "ewb-preview.invalid" || !uri.IsDefaultPort || uri.UserInfo.Length != 0) return null;
        var tail = raw[(Origin.Length + 1)..];
        var name = tail.Split('?', '#')[0];
        // Flat, exact names only. Refuse encoded traversal, duplicate slashes and other origins.
        if (!Assets.Contains(name) || uri.AbsolutePath != "/" + name) return null;
        return name;
    }
    /// <summary>Route files are for Tier 3 and up, as on the website. The profile is the one from the last sign-in, so routes also open offline.</summary>
    public static bool IsRouteFile(string file) => file.StartsWith("plan-route", StringComparison.Ordinal);
    public static bool RoutesOpen(string? profile)
    {
        try { using var doc = System.Text.Json.JsonDocument.Parse(profile ?? "{}"); return doc.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object && doc.RootElement.TryGetProperty("subscriptionTier", out var t) && t.ValueKind == System.Text.Json.JsonValueKind.String && t.GetString() is ("TIER_3" or "TIER_4" or "ADMIN"); }
        catch (System.Text.Json.JsonException) { return false; }
    }
    public static bool ResourceAllowed(string? raw, string method) => (method is "GET" or "HEAD") && AssetName(raw) is not null;
    // A page opens only with the exact query string registered for one of its tools.
    // The fragment only picks which of that page's tools is shown.
    public static Tool? ToolFor(string? raw)
    {
        var name = AssetName(raw);
        if (name is null) return null;
        // Compare the raw text so an encoded or normalized variant is never treated as a registered route.
        var hash = raw!.IndexOf('#');
        var fragment = hash < 0 ? "" : raw[hash..];
        var beforeFragment = hash < 0 ? raw : raw[..hash];
        var mark = beforeFragment.IndexOf('?');
        var query = mark < 0 ? "" : beforeFragment[mark..];
        var matches = Tools.Where(t => t.Page == name && string.Equals(t.Query, query, StringComparison.Ordinal)).ToList();
        return matches.FirstOrDefault(t => t.Fragment == fragment) ?? matches.FirstOrDefault();
    }
    public static bool NavigationAllowed(string? raw) => ToolFor(raw) is not null;
    // Worksheet "All tools" buttons target the portal finder, which is not packaged; the shell shows its own launcher.
    public static bool IsLauncherRequest(string? raw) => raw is not null &&
        (raw == Origin + "/start.html" || raw.StartsWith(Origin + "/start.html?", StringComparison.Ordinal));
    // Existing worksheets go to "/" when the portal answers 401.
    public static bool IsSignInRequest(string? raw) => raw == Origin + "/";
    // Earlier previews saved this ID; the shared web catalog uses the calc- form.
    public static string CanonicalId(string id) => id == "soil-resistivity" ? "calc-soil-resistivity" : Folded.GetValueOrDefault(id, id);
    public static bool FrameAllowed(string? raw) => AssetName(raw)=="circuit-visual.html" && !new Uri(raw!).Query.Any();
    public static bool IsAccountRequest(string? raw) => raw is not null && raw.StartsWith(Origin + "/api/", StringComparison.Ordinal);
    public static IEnumerable<Tool> Search(string? query)
    {
        var words = (query ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        bool Has(string text) => words.All(w => text.Contains(w, StringComparison.OrdinalIgnoreCase));
        string Shown(Tool t) => t.Name + " " + t.Description + " " + t.Category + " " + t.Id;
        // Enter opens the first match, so tools that show the words come before tools that only know them.
        return AllTools.Where(t => Has(Shown(t))).Concat(AllTools.Where(t => !Has(Shown(t)) && Has(Shown(t) + " " + SearchWords.GetValueOrDefault(t.Id))));
    }
    // Search words from the shared tool directory that the web, iPhone and Android apps use.
    private static readonly Lazy<IReadOnlyDictionary<string, string>> Words = new(() =>
    {
        using var stream = typeof(PreviewPolicy).Assembly.GetManifestResourceStream("tool-directory.json");
        if (stream is null) return new Dictionary<string, string>();
        using var directory = System.Text.Json.JsonDocument.Parse(stream);
        return directory.RootElement.EnumerateArray().ToDictionary(t => t.GetProperty("id").GetString()!, t => t.GetProperty("keywords").GetString()!);
    });
    public static IReadOnlyDictionary<string, string> SearchWords => Words.Value;
    public static int Columns(double width) => width >= 1100 ? 3 : width >= 660 ? 2 : 1;
}
