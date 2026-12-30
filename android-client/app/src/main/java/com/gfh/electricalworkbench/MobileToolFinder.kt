package com.gfh.electricalworkbench

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Native task navigation; favourite and recent IDs stay on this device and account. */
internal data class MobileTask(
    val id: String, val title: String, val detail: String,
    val group: String, val search: String, val destination: String,
    val offline: Boolean = false
)

private val nativeTasks = listOf(
    MobileTask("wire-connector-selector", "Wire Nut & Connector Sizing", "Testing preview: compare wire nuts, Marrettes and lever splices", "Installation", "wire nut wire nuts wire connector selector sizing marrette marrettes marette marets splice connector wagos wago ideal lever push in twist on wing awg stranded solid pigtail", "/wire-connector-selector.html"),
    MobileTask("conduit-marks", "Conduit Bender · Field Marks", "Tape marks, facing and guided bend steps", "Installation", "conduit offset saddle kick 90 gooseneck shepherd shepherds sheppard hook shoe", "/bend-calcs.html", true),
    MobileTask("bender-calibrate", "Calibrate a Conduit Bender", "Measure shoe deduct and gain", "Installation", "shoe profile", "/bender-calibration.html", true),
    MobileTask("pull-box", "Pull Box Dimensions", "Straight, angle, U-pull, multi-row entries and 3D", "Installation", "junction box wall", "/pull-box-calcs.html", true),
    MobileTask("burial-depth", "Underground Burial Depth · LV & HV", "CEC Table 53 cover, HV and utility trench planning", "Installation", "high voltage low voltage cable conduit direct burial table 53 trench depths 12-012 36 excavation", "/burial-depth.html"),
    MobileTask("strut-rack", "3D Strut Rack Builder", "Panel and disconnect frames, channel cuts, hardware estimates and 3D layout", "Installation", "unistrut channel rack panel disconnect frame stand cut list", "/strut-rack-builder.html"),
    MobileTask("calculator-center", "CEC Calculators · Find a Tool", "One searchable directory for CEC calculations and specialist formulas", "Calculations", "cec code regular advanced guided busbar welder transformer capacitor conduit fill motor tap neutral hospital load service", "/start.html?category=calculations"),
    MobileTask("busbar", "Busbar & Parallel Straps", "Size busbars and parallel strap count", "Calculations", "busbar number of straps copper aluminum section 4", "/calculators.html?section=s4&tab=1"),
    MobileTask("welder", "Welder Circuit Calculations", "Single / multiple welder duty-cycle sizing", "Calculations", "welder arc resistance feeder duty cycle", "/calculators.html?section=s42&tab=0"),
    MobileTask("capacitor", "Capacitor & Power Factor", "kVAR and capacitor bank calculations", "Calculations", "capacitor power factor pf correction kvar", "/calculators.html?section=s26&tab=5"),
    MobileTask("conduit-fill", "Conduit Fill & Sizing", "Mixed conductors, 2D cross-section and rotatable 3D", "Calculations", "conduit wire fill emt pvc raceway sizing", "/conduit-fill.html", true),
    MobileTask("box-fill", "Box Fill · Testing Preview", "Mixed conductors, box catalog and 2D/3D", "Calculations", "box junction conductor volume hickey stud 1900 octagon part number", "/box-fill.html", true),
    MobileTask("heating", "Electric Heating", "Electric heater current and continuous-load review", "Calculations", "heater heating watts continuous hvac", "/advanced-calculations.html?tool=hvac&focus=heating"),
    MobileTask("conductor-drop", "Circuit Sizing & Voltage Drop", "Ampacity, derating, voltage drop and length", "Calculations", "wire cable table d3", "native:circuit", true),
    MobileTask("service-demand", "Service Load Calculations", "Demand for hospital, schools, apartments and homes", "Calculations", "residential hotel feeder demand", "/guided-calculators.html?tool=service"),
    MobileTask("transformer", "Transformer & Load Sizing", "Transformer currents and loads", "Calculations", "kva primary secondary", "native:transformer", true),
    MobileTask("motor", "Motor Protection & Starter Sizing", "Fuse, breaker, overload and starter checks", "Calculations", "motor ocpd flc fuse class j rk1 rk5 cc t l hrc time delay breaker type interrupting rating", "/calculators.html?section=s28&tab=0"),
    MobileTask("motor-drive-select", "Motor Starter & Drive Selector", "Compare DOL, wye-delta, soft starters, VFD and AC/DC motor controls", "Calculations", "motor starter variable speed vfd softstarter capacitor ac dc", "/motor-starter-selector.html"),
    MobileTask("refrigeration", "Refrigeration Motor Sizing", "Compressor RLA/LRA and MCA/MOCP", "Calculations", "hvac compressor", "/calculators.html?section=s28&tab=5"),
    MobileTask("grounding", "Grounding & Bonding", "Ground wire, bonding jumper, rods, and substation grounding", "Calculations", "cec section 10 ground wire jumper electrode rod plate substation fence mat", "/grounding-bonding.html", true),
    MobileTask("fire-pump", "Fire Pump Circuit", "Pump motor and controller worksheet", "Calculations", "jockey locked rotor", "/guided-calculators.html?tool=firepump"),
    MobileTask("advanced-code", "Previous Advanced CEC Shortcut", "Opens unified calculator finder (older favourites)", "Calculations", "legacy advanced cec calculator", "/start.html?category=calculations"),
    MobileTask("relay", "Protection & Relay Calculators", "CT/PT ratios and relay pickup", "Power & Protection", "4 20ma", "native:relay", true),
    MobileTask("power", "Power System Analysis - Web", "Per-unit, short-circuit and sequence studies (connection required)", "Power & Protection", "fault impedance", "native:power"),
    MobileTask("fault", "Equipment Troubleshooting", "Fault isolation, diagnostic guides and work orders", "Troubleshooting", "vfd plc mine motor diagnostic procedures relay", "native:fault", true),
    MobileTask("nameplates", "Equipment Nameplates", "Capture and verify equipment ratings", "Testing & Commissioning", "field records photo asset", "native:nameplate", true),
    MobileTask("commission", "Testing & Commissioning", "Record test measurements and equipment sign-off", "Testing & Commissioning", "field test records", "native:commission", true),
    MobileTask("inspection", "Inspection Records", "Record field inspection findings", "Testing & Commissioning", "field inspection", "native:inspection", true),
    MobileTask("part-finder", "Find a Part", "Scan or photograph a part, cable, reel or screw to find what it is, its use and its manual", "Installation", "part finder identify lookup look up scan scanner barcode bar code qr upc ean gtin label photo picture cable reel spool jacket legend part number catalogue catalog model manual data sheet datasheet spec sheet manufacturer screw screws bolt bolts nut nuts washer washers anchor anchors hardware fastener thread threaded rod tapcon robertson grade head marking what is this chatgpt ai", "/part-finder.html"),
    MobileTask("symbol-count", "Count Symbols on a Plan", "Count receptacles, lights and other symbols on a PDF or photo, then plan conduit, BX or tray routes", "Projects & Learning", "symbol recognition detect ai takeoff blueprint pdf photo screenshot legend bx ac90 conduit routing route riser cable tray fire alarm 3d", "/plan-takeoff.html"),
    MobileTask("takeoff", "Drawing Takeoff", "Scale a drawing and calculate material quantities", "Projects & Learning", "blueprint measure", "native:blueprint", true),
    MobileTask("fault-current", "Transformer Fault Current", "Transformer-terminal fault-current estimate", "Power & Protection", "short circuit impedance", "native:fault-current", true),
    MobileTask("motor-control", "Motor Control Simulator", "Starter logic, timers and interlocks", "Power & Protection", "ladder control simulation", "/field-suite.html#controls"),
    MobileTask("panel-designer", "Panel Designer", "Lay out breakers, feed other panels, draw the wiring and print the panel schedule", "Power & Protection", "panelboard circuit receptacle breaker subpanel feeder schedule smoke fire alarm", "/one-line.html?panel=new"),
    MobileTask("one-line", "One-line Drawing", "One-lines with switchgear and MCCs; load flow, faults, coordination and ETAP Excel files", "Power & Protection", "sld diagram", "/one-line.html"),
    MobileTask("code-reference", "Electrical Code Reference", "Rule starting points and related calculators", "Code Reference", "cec oesc rule section", "/field-suite.html#code"),
    MobileTask("quote", "Build a Job Quote", "Materials, labour and taxes", "Projects & Learning", "estimate contractor", "/field-suite.html#quote"),
    MobileTask("local-projects", "Projects & Saved Work", "Project log, material takeoff and synchronized records", "Projects & Learning", "cable records", "native:projects", true),
    MobileTask("quiz", "Red Seal Daily Quiz", "309A practice questions", "Projects & Learning", "exam learning", "native:learn", true),
    MobileTask("career", "Trade Hours & Career", "Hours, skills and credentials", "Projects & Learning", "apprentice", "native:career", true),
    MobileTask("safety", "Electrical Safety", "PPE, approach and inspection guidance", "Projects & Learning", "loto", "native:safety", true),
    MobileTask("saved", "Saved Cloud Work", "Cloud-synced records and exports", "Projects & Learning", "sync backup", "/account-records.html"),
    MobileTask("code-updates", "Code Updates & Bulletins", "CEC/OESC notices and ESA bulletins", "Projects & Learning", "electrical code ontario news", "/news.html")
)

/** Opens a tool from Home or the tool list, and puts it first in the recent tools. False when this edition does not offer it. */
internal fun openMobileTask(context:Context,username:String,task:MobileTask,onOpenWeb:(String)->Unit,
    onOpenMore:(MoreArea)->Unit,onOpenSafety:()->Unit):Boolean {
    if (BuildConfig.PLAY_DISTRIBUTION && !isPlayTaskAvailable(task.destination)) return false
    noteToolOpened(context,username,task.id)
    when(task.destination) {
        "native:pull"->onOpenWeb("/pull-box-calcs.html")
        "native:circuit"->context.startActivity(Intent(context,CircuitSizingActivity::class.java).putExtra("accountUsername",username))
        "native:transformer"->context.startActivity(Intent(context,TransformerSizingActivity::class.java))
        "native:relay"->context.startActivity(Intent(context,IndustrialFieldActivity::class.java))
        "native:power"->if (BuildConfig.PLAY_DISTRIBUTION) onOpenWeb(PLAY_ENGINEERING_PATH) else context.startActivity(Intent(context,EngineeringPowerActivity::class.java))
        "native:fault"->context.startActivity(Intent(context,FieldSizingActivity::class.java).putExtra("toolTab","Troubleshooting").putExtra("singleTool",true))
        "native:field"->onOpenMore(MoreArea.FIELD)
        "native:nameplate"->onOpenMore(MoreArea.NAMEPLATE)
        "native:commission"->onOpenMore(MoreArea.COMMISSION)
        "native:inspection"->onOpenMore(MoreArea.INSPECTION)
        "native:blueprint"->onOpenMore(MoreArea.BLUEPRINT)
        "native:fault-current"->onOpenMore(MoreArea.FAULT_CURRENT)
        "native:ground-bond"->onOpenWeb("/grounding-bonding.html")
        "native:projects"->onOpenMore(MoreArea.PROJECTS)
        "native:learn"->onOpenMore(MoreArea.LEARN)
        "native:career"->onOpenMore(MoreArea.CAREER)
        "native:safety"->onOpenSafety()
        else->onOpenWeb(task.destination)
    }
    return true
}

private fun shortcuts(context:Context,username:String)=
    context.getSharedPreferences("ewb.tool.shortcuts.v1."+username,Context.MODE_PRIVATE)

internal fun noteToolOpened(context:Context,username:String,id:String) {
    shortcuts(context,username).edit().putString("recent",(listOf(id)+recentTaskIds(context,username).filter{it!=id}).take(8).joinToString("|")).apply()
    UsageReports.toolOpened(context,id)
}

/** Recent tools under their present names; older names still count. */
internal fun recentTaskIds(context:Context,username:String):List<String> =
    shortcuts(context,username).getString("recent","")?.split("|")?.filter{it.isNotBlank()}?.map(::presentTaskId)?.distinct()?:emptyList()

private fun presentTaskId(id:String)=when(id){"fault-offline"->"fault";"jobsite"->"commission";"advanced-code","calculator-center"->"conductor-drop";"saved"->"local-projects";"splitter-planner"->"one-line";"fuse-type"->"motor";else->id}

/** The last tools opened, for Home. Tools this edition does not offer are left out. */
internal fun recentTasks(context:Context,username:String,count:Int):List<MobileTask> {
    val all=sharedDirectory(context).filter { !BuildConfig.PLAY_DISTRIBUTION || isPlayTaskAvailable(it.destination) }
    return recentTaskIds(context,username).mapNotNull{id->all.find{it.id==id}}.take(count)
}

@Composable
internal fun MobileToolFinder(username:String,onOpenWeb:(String)->Unit,
    onOpenMore:(MoreArea)->Unit,onOpenSafety:()->Unit) {
    val context=LocalContext.current
    val allTasks=remember(context){sharedDirectory(context).filter { !BuildConfig.PLAY_DISTRIBUTION || isPlayTaskAvailable(it.destination) }}
    val preferences=remember(username) {
        context.getSharedPreferences("ewb.tool.shortcuts.v1."+username,Context.MODE_PRIVATE)
    }
    // Kept while a tool is open, with the scroll position, so Back returns to the same search.
    var query by rememberSaveable(username){mutableStateOf("")}
    var group by rememberSaveable(username){mutableStateOf("All")}
    var menu by remember{mutableStateOf(false)}
    var showAll by rememberSaveable{mutableStateOf(false)}
    var favourites by remember(username) {
        mutableStateOf(preferences.getStringSet("favourites",emptySet())?.map(::presentTaskId)?.toSet()?:emptySet())
    }
    var recent by remember(username) {
        mutableStateOf(recentTaskIds(context,username))
    }
    // Opening a tool must not move it in the list being read, so the order holds until the search changes.
    val listed=rememberSaveable(username,query,group,showAll){recent.joinToString("|")}.split("|")
    fun open(task:MobileTask) {
        if (!openMobileTask(context,username,task,onOpenWeb,onOpenMore,onOpenSafety)) return
        recent=recentTaskIds(context,username)
    }
    fun toggleFavourite(task: MobileTask) {
        favourites = if (task.id in favourites) favourites - task.id else favourites + task.id
        preferences.edit().putStringSet("favourites", favourites.toSet()).apply()
    }
    val categories=listOf("All","Installation","Powerline & Utility","Calculations","Power & Protection","Troubleshooting","Testing & Commissioning","Projects & Learning","Code Reference","Health & Safety")
    val alternateIds=setOf("advanced-code")
    val filtered=allTasks.filter{ task->
        (group=="All"||group==task.group)&&
        task.id!="advanced-code"&&
        (showAll||query.isNotBlank()||task.id !in alternateIds||task.id in favourites)&&
            query.trim().lowercase().split(Regex("\\s+")).all{word->
                word.isBlank()||(task.title+" "+task.detail+" "+task.search).lowercase().contains(word)
            }
    }.sortedWith(compareBy<MobileTask>{if(favourites.contains(it.id))0 else 1}
        .thenBy{val n=listed.indexOf(it.id);if(n<0)1000 else n}.thenBy{it.title})
    val featured=listOf("conduit-marks","conductor-drop","pull-box","wire-connector-selector","conduit-fill","box-fill","strut-rack")
    val compact=query.isBlank()&&group=="All"&&!showAll
    val visibleTasks=if(compact)featured.mapNotNull{id->filtered.find{it.id==id && it.id !in favourites}} else filtered
    val pinned=if(compact)favourites.mapNotNull{id->allTasks.find{it.id==id}}.take(3) else emptyList()
    val recentlyUsed=if(compact)recent.firstNotNullOfOrNull{id->allTasks.find{it.id==id}} else null

    MWPage("Tools","Local tools work offline; cloud tools require internet.") {
        OutlinedTextField(value=query,onValueChange={query=it},singleLine=true,
            label={Text("Search tools by job or calculation")},
            placeholder={Text("Offset, motor fuse, voltage drop")},
            trailingIcon=if(query.isEmpty()) null else {{
                IconButton(onClick={query=""},modifier=Modifier.semantics{contentDescription="Clear search"}){Text("✕",color=MWMuted,fontSize=18.sp)}
            }},
            modifier=Modifier.fillMaxWidth())
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,
            horizontalArrangement=Arrangement.spacedBy(8.dp)){
            Box(Modifier.weight(1f)){
                OutlinedButton(onClick={menu=true},modifier=Modifier.fillMaxWidth(),shape=RoundedCornerShape(8.dp)) {
                    Text(group+" ▾",maxLines=1,overflow=TextOverflow.Ellipsis)
                }
                DropdownMenu(expanded=menu,onDismissRequest={menu=false}){
                    categories.forEach{item->
                        DropdownMenuItem(text={Text(item)},onClick={group=item;menu=false})
                    }
                }
            }
        }
        if(pinned.isNotEmpty()){
            SectionLine("Favourites")
            pinned.forEach { task ->
                ToolShortcutCard(task, true, true, Modifier.fillMaxWidth(), { open(task) }, { toggleFavourite(task) })
            }
        }
        if(recentlyUsed!=null&&recentlyUsed.id !in favourites) {
            Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)){
                Text("Recent",color=MWMuted,fontSize=12.sp)
                OutlinedButton(onClick={open(recentlyUsed)},modifier=Modifier.weight(1f),shape=RoundedCornerShape(8.dp),
                    contentPadding=PaddingValues(horizontal=12.dp,vertical=8.dp)){
                    Text(recentlyUsed.title,maxLines=2,overflow=TextOverflow.Ellipsis)
                }
            }
        }
        SectionLine(if(compact)"Quick tools" else "Matching tools")
        if(visibleTasks.isEmpty())MWCard("No matching tools"){
            OpenSwitch()
            Text("Try a shorter search or choose All.",color=MWMuted)
        }
        if(compact){
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val columns=quickToolColumns(maxWidth.value,LocalDensity.current.fontScale)
                Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
                    visibleTasks.chunked(columns).forEach { items ->
                        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                            horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                            items.forEach { task ->
                                ToolShortcutCard(task, task.id in favourites, true,
                                    Modifier.weight(1f).fillMaxHeight(), { open(task) }, { toggleFavourite(task) })
                            }
                            repeat(columns-items.size) { Box(Modifier.weight(1f)) }
                        }
                    }
                }
            }
        } else visibleTasks.forEach { task ->
            ToolShortcutCard(task, task.id in favourites, false, Modifier.fillMaxWidth(),
                { open(task) }, { toggleFavourite(task) })
        }
        if(compact) OutlinedButton(onClick={showAll=true},modifier=Modifier.fillMaxWidth()){
            Text("Show all tools")
        } else if(query.isBlank()&&group=="All")
            OutlinedButton(onClick={showAll=false},modifier=Modifier.fillMaxWidth()){
                Text("Show common tasks only")
            }
        if(query.isBlank()&&group=="All") OutlinedButton(onClick={onOpenWeb("/field-workflows.html")},modifier=Modifier.fillMaxWidth()){Text("Guided workflows (optional)")}
        Text(visibleTasks.size.toString()+" of "+filtered.size+" tools · Shortcuts stay on this device.",
            color=MWMuted,fontSize=12.sp)
        if(!compact&&recent.isNotEmpty())
            OutlinedButton(onClick={
                recent=emptyList()
                preferences.edit().remove("recent").apply()
            },modifier=Modifier.fillMaxWidth()){Text("Clear recent tools")}
        Text("Verify applicable CEC/OESC rules and equipment data before field use.",color=MWMuted,fontSize=12.sp)
    }
}

/** Independent launch and favourite targets. Never place a favourite button inside a clickable card. */
@Composable
private fun ToolShortcutCard(task: MobileTask, favourite: Boolean, compact: Boolean,
    modifier: Modifier, onOpen: () -> Unit, onFavourite: () -> Unit) {
    val label=quickToolLabel(task.id,task.title)
    val needsInternet=!task.offline && !opensOffline(task.destination, BuildConfig.PLAY_DISTRIBUTION)
    val secondary=if(compact) listOfNotNull(label.subtitle, if(needsInternet) "Online" else null).joinToString(" · ")
        else task.detail + if(needsInternet) " · Internet required" else ""
    Surface(modifier=modifier, shape=RoundedCornerShape(10.dp),
        color=EWColors.card, border=BorderStroke(1.dp,EWColors.hairline)) {
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
            Column(Modifier.weight(1f).heightIn(min=72.dp)
                .clickable(role=Role.Button,onClick=onOpen)
                .semantics { contentDescription=task.title }
                .padding(start=12.dp,end=2.dp,top=10.dp,bottom=10.dp),
                verticalArrangement=Arrangement.spacedBy(4.dp,Alignment.CenterVertically)) {
                ToolTile(toolDrawing(task.id,task.group))
                Text(if(compact) label.title else task.title,color=EWColors.text,
                    fontSize=14.sp,lineHeight=18.sp,fontWeight=FontWeight.SemiBold)
                if(secondary.isNotBlank()) Text(secondary,color=EWColors.muted,fontSize=11.sp,lineHeight=14.sp)
            }
            IconButton(onClick=onFavourite,modifier=Modifier.size(48.dp).semantics {
                contentDescription=(if(favourite) "Remove " else "Add ") + task.title +
                    if(favourite) " from favourites" else " to favourites"
            }) {
                Text(if(favourite) "★" else "☆",fontSize=22.sp,color=if(favourite) EWColors.primary else EWColors.muted)
            }
        }
    }
}

/** Canonical catalog entries use the existing native destination wherever available. */
internal fun isPlayTaskAvailable(destination: String): Boolean =
    opensOffline(destination, play = true) ||
        destination in setOf("/news.html", PLAY_CONDUIT_ROUTE_PATH, PLAY_ENGINEERING_PATH, PLAY_RECORDS_PATH, "/account-records.html", "/troubleshooting-kb.html")


private fun sharedDirectory(context: android.content.Context): List<MobileTask> {
    val aliases=mapOf("calc-voltage" to "conductor-drop","calc-service" to "service-demand","calc-transformer" to "transformer","calc-motors" to "motor","calc-drives" to "motor-drive-select","calc-refrigeration" to "refrigeration","calc-grounding" to "grounding","calc-firepump" to "fire-pump","calc-busbar" to "busbar","calc-welders" to "welder","calc-capacitor" to "capacitor","calc-conduit-fill" to "conduit-fill","calc-box-fill" to "box-fill","calc-heating" to "heating","projects" to "local-projects")
    val groups=mapOf("installation" to "Installation","utility" to "Powerline & Utility","calculations" to "Calculations","engineering" to "Power & Protection","troubleshooting" to "Troubleshooting","testing" to "Testing & Commissioning","projects" to "Projects & Learning","reference" to "Code Reference","safety" to "Health & Safety")
    val native=nativeTasks.associateBy { it.id }
    val shared=runCatching {
        val json=org.json.JSONArray(context.assets.open("tool-directory.json").bufferedReader().use { it.readText() })
        (0 until json.length()).map { index ->
            val item=json.getJSONObject(index)
            val id=item.getString("id")
            // The phone's own entry keeps its name and also answers to the shared search words.
            native[aliases[id] ?: id]?.let { it.copy(search=it.search+" "+item.getString("keywords")) } ?: MobileTask(id,item.getString("name"),item.getString("description"),groups[item.getString("category")] ?: "Calculations",item.getString("keywords"),item.getString("path"))
        }
    }.getOrDefault(emptyList())
    return (shared+nativeTasks).distinctBy { it.id }.filter { it.id !in setOf("calculator-center","advanced-code","saved") }
}
