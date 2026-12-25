package com.gfh.electricalworkbench

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import java.util.Locale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import org.json.JSONObject

/** One-screen native offline planning worksheet. Never certifies Code compliance. */
class CircuitSizingActivity: ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        EWColors.load(this)
        setContent {
            ElectricalUiTheme { CircuitSizingScreen(intent.getStringExtra("accountUsername").orEmpty()) }
        }
    }
}

@Composable
private fun CircuitSizingScreen(username:String) {
    val context=LocalContext.current
    var pdfClient by remember {mutableStateOf("")}
    var pdfSite by remember {mutableStateOf("")}
    var pdfReviewer by remember {mutableStateOf("")}
    var pdfStatus by remember {mutableStateOf("Select a saved revision, then export its complete calculation PDF.")}
    var selectedRevision by remember {mutableStateOf<JSONObject?>(null)}
    var pendingPdf by remember {mutableStateOf<ByteArray?>(null)}
    val savePdf=rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/pdf")
    ){ uri ->
        val bytes=pendingPdf
        if(uri!=null&&bytes!=null){
            pdfStatus=runCatching {
                val out=context.contentResolver.openOutputStream(uri)
                    ?: error("Unable to open selected destination.")
                out.use{it.write(bytes)}
                "PDF saved to selected location. Preliminary report; not Code verified."
            }.getOrElse { "PDF could not be saved: "+(it.message ?: "Write failed.") }
        } else if(uri==null) {
            pdfStatus="PDF export cancelled."
        }
        pendingPdf=null
    }
    var project by remember {mutableStateOf("Field project")}
    var worksheetTitle by remember {mutableStateOf("Circuit 1")}
    var fieldNotes by remember {mutableStateOf("")}
    var saveStatus by remember {mutableStateOf("Each save creates a dated revision. Project records sync through your signed-in account when online.")}
    var savedRows by remember(username) {mutableStateOf(
        if(username.isBlank()) emptyList() else CircuitWorksheetStore.records(context,username)
    )}
    var lastInputs by remember {mutableStateOf<CircuitReviewMath.Input?>(null)}
    var lastResults by remember {mutableStateOf<CircuitReviewMath.Result?>(null)}
    var lastDescription by remember {mutableStateOf("")}
    var lastTable by remember {mutableStateOf("")}
    var load by remember {mutableStateOf("40")}
    var voltage by remember {mutableStateOf("600")}
    var phases by remember {mutableStateOf("3")}
    var run by remember {mutableStateOf("40")}
    var device by remember {mutableStateOf("50")}
    var multiplier by remember {mutableStateOf("1.25")}
    var description by remember {mutableStateOf("Selected conductor")}
    var table by remember {mutableStateOf("Table 2")}
    var terminal by remember {mutableStateOf("75")}
    var insulation by remember {mutableStateOf("90")}
    var base by remember {mutableStateOf("85")}
    var ambient by remember {mutableStateOf("1.00")}
    var group by remember {mutableStateOf("1.00")}
    var cm by remember {mutableStateOf("66360")}
    var k by remember {mutableStateOf("12.9")}
    var dropLimit by remember {mutableStateOf("3")}
    var showCustomSystem by remember {mutableStateOf(false)}
    var showWorked by remember {mutableStateOf(false)}
    var quickEdit by remember {mutableStateOf<CircuitDiagramPart?>(null)}
    var showVD by remember {mutableStateOf(false)}
    var showArchive by remember {mutableStateOf(false)}
    var presetMenu by remember {mutableStateOf(false)}
    var currentStep by remember { mutableIntStateOf(0) }
    var visualPayload by remember { mutableStateOf<String?>(null) }
    var result by remember {mutableStateOf("Replace sample inputs with your actual circuit data, then calculate.")}
    fun currentInputs()=CircuitReviewMath.Input(
        NumberEntry.read("Actual load",load),NumberEntry.read("Load multiplier",multiplier),NumberEntry.read("System voltage",voltage),
        NumberEntry.phases(phases),NumberEntry.read("One-way run",run),NumberEntry.read("Selected area",cm),
        NumberEntry.read("K factor",k),NumberEntry.read("Column ampacity",base),
        NumberEntry.whole("Termination temperature",terminal),NumberEntry.whole("Insulation temperature",insulation),
        NumberEntry.read("Ambient factor",ambient),NumberEntry.read("Grouping factor",group),
        NumberEntry.read("Breaker / fuse",device),NumberEntry.read("Maximum voltage drop",dropLimit)
    )

    fun reviewCircuit() {
            lastInputs=null;lastResults=null
            result=runCatching {
                val inputs=currentInputs()
                val r=CircuitReviewMath.calculate(inputs)
                lastInputs=inputs;lastResults=r;lastDescription=description;lastTable=table
                fun fmt(v:Double)=String.format(Locale.CANADA,"%.2f",v)
                buildString {
                    appendLine(description+" · "+table+" / "+terminal+"°C termination")
                    appendLine()
                    appendLine("1 · LOAD & CONDUCTOR")
                    appendLine("Required sizing current = "+fmt(inputs.loadA)+" × "+
                        fmt(inputs.designMultiplier)+" = "+fmt(r.designCurrentA)+" A")
                    appendLine("Corrected ampacity = "+fmt(inputs.terminalColumnAmpacityA)+" × "+
                        fmt(inputs.ambientFactor)+" × "+fmt(inputs.groupingFactor)+" = "+
                        fmt(r.adjustedAmpacityA)+" A")
                    appendLine("Ampacity arithmetic: "+if(r.ampacityArithmeticFits)"WITHIN ENTERED LIMIT" else "FAIL")
                    appendLine("Margin: "+fmt(r.conductorMarginA)+" A")
                    appendLine()
                    appendLine("2 · VOLTAGE DROP")
                    appendLine("Estimated drop: "+fmt(r.voltageDropV)+" V ("+fmt(r.voltageDropPercent)+"%)")
                    appendLine("Entered limit: "+fmt(r.allowableDropV)+" V ("+fmt(inputs.maxVoltageDropPercent)+"%)")
                    appendLine("VD screen: "+if(r.voltageDropArithmeticFits)"WITHIN ENTERED LIMIT" else "EXCEEDS LIMIT")
                    appendLine("Minimum area for entered VD target: "+fmt(r.minimumCircularMilsForDrop)+" circular mils")
                    appendLine("Maximum one-way length for selected area: "+fmt(r.maximumOneWayLengthM)+" m")
                    appendLine()
                    appendLine("3 · GENERAL-PURPOSE OCPD ARITHMETIC")
                    appendLine("Selected device: "+fmt(inputs.selectedOcpdA)+" A")
                    appendLine(if(r.protectionScreenFits)"Within conservative entered bounds" else "Review device/load/ampacity")
                    appendLine()
                    appendLine("NOT CODE VERIFIED. Confirm CEC/OESC Table 1–4 and 5A/5C data, terminal marks, cable method, neutral counts, actual OCPD and special load provisions. No legal conductor size or device is automatically selected. K-factor VD is approximate; also check upstream feeder drop.")
                }.trim()
            }.getOrElse{ "Check inputs: "+(it.message?:"Enter finite positive measurements.") }
    }
    fun invalidateReview() {
        lastInputs=null;lastResults=null
        result="Inputs changed. Review the current circuit to update results."
    }
    val reviewIsCurrent=CircuitWorkspacePolicy.reviewMatches(lastInputs,
        runCatching{currentInputs()}.getOrNull(),lastDescription,description,lastTable,table)
    val workspaceScroll=rememberScrollState()
    LaunchedEffect(currentStep,lastResults) { workspaceScroll.scrollTo(0) }
    quickEdit?.let { part ->
        AlertDialog(onDismissRequest={quickEdit=null},
            title={Text(when(part) {
                CircuitDiagramPart.SOURCE -> "Panel / protection"
                CircuitDiagramPart.RUN -> "Cable run"
                CircuitDiagramPart.LOAD -> "Load"
            })},
            text={
                Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                    when(part) {
                        CircuitDiagramPart.SOURCE -> {
                            CircuitNumber("System voltage (V)",voltage){voltage=it;invalidateReview()}
                            CircuitSelect("Phases",phases,listOf("1","3")){phases=it;invalidateReview()}
                            CircuitNumber("Breaker / fuse (A)",device){device=it;invalidateReview()}
                        }
                        CircuitDiagramPart.RUN -> {
                            CircuitNumber("One-way run (m)",run){run=it;invalidateReview()}
                            OutlinedButton(onClick={quickEdit=null;currentStep=1},modifier=Modifier.fillMaxWidth()) {
                                Text("Edit conductor and conditions")
                            }
                        }
                        CircuitDiagramPart.LOAD -> {
                            CircuitNumber("Actual load (A)",load){load=it;invalidateReview()}
                            CircuitSelect("Entered load multiplier",multiplier,listOf("1.00","1.25")){multiplier=it;invalidateReview()}
                        }
                    }
                }
            },confirmButton={TextButton(onClick={quickEdit=null}){Text("Done")}})
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()
        .padding(12.dp),
        verticalArrangement=Arrangement.spacedBy(8.dp)) {
        Text("Circuit sizing",style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Bold)
        Row(Modifier.fillMaxWidth(),verticalAlignment=androidx.compose.ui.Alignment.CenterVertically,
            horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            Text("Step "+(currentStep+1)+" of 3 · "+
                listOf("Circuit","Conductor","Result")[currentStep],
                color=EWColors.primary,fontWeight=FontWeight.Bold,
                modifier=Modifier.weight(1f))
            if(currentStep>0) OutlinedButton(onClick={currentStep--;showArchive=false}){
                Text("← Back")
            }
        }
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(workspaceScroll),
            verticalArrangement=Arrangement.spacedBy(8.dp)) {
        CircuitWorkspaceDiagram(voltage,phases,device,run,load){quickEdit=it}
        if(currentStep==0) {
        CircuitInputCard("Circuit inputs") {
            Text("System voltage and phase",
                style=MaterialTheme.typography.bodySmall,color=EWColors.muted)
            Box(Modifier.fillMaxWidth()) {
                OutlinedButton(onClick={presetMenu=true},modifier=Modifier.fillMaxWidth()) {
                    Text(voltage+" V · "+phases+"φ  ▾")
                }
                DropdownMenu(expanded=presetMenu,onDismissRequest={presetMenu=false}) {
                    listOf(
                        Triple("120 V · 1φ","120","1"),
                        Triple("208 V · 3φ","208","3"),
                        Triple("347 V · 1φ","347","1"),
                        Triple("600 V · 3φ","600","3")
                    ).forEach { (label,volts,phase)->
                        DropdownMenuItem(text={Text(label)},onClick={
                            presetMenu=false
                            voltage=volts;phases=phase
                            invalidateReview()
                            result="System selected. Confirm all actual circuit data, then calculate."
                        })
                    }
                }
            }
            if(showCustomSystem) CircuitFieldPair(
                { CircuitNumber("System voltage (V)",voltage){voltage=it} },
                { CircuitSelect("Phases",phases,listOf("1","3")){phases=it} })
            TextButton(onClick={showCustomSystem=!showCustomSystem}) {
                Text(if(showCustomSystem) "Hide custom system fields" else "Custom voltage / phases")
            }
            CircuitFieldPair(
                { CircuitNumber("Actual load (A)",load){load=it} },
                { CircuitNumber("Breaker / fuse (A)",device){device=it} })
            CircuitFieldPair(
                { CircuitNumber("One-way run (m)",run){run=it} },
                { CircuitSelect("Load multiplier",multiplier,listOf("1.00","1.25")){multiplier=it} })
            Text("Load multiplier is an entered assumption; verify actual equipment and applicable rules.",
                style=MaterialTheme.typography.bodySmall,color=EWColors.warning)
        }
        }
        if(currentStep==1) {
        CircuitInputCard("Conductor and conditions") {
            Text("Use the equipment TERMINATION-temperature column, not automatically the wire's 90°C insulation column.",
                style=MaterialTheme.typography.bodySmall,color=EWColors.warning)
            CircuitNumber("Selected conductor label",description,false){description=it}
            CircuitFieldPair(
                { CircuitSelect("Ampacity reference",table,listOf("Table 1","Table 2","Table 3","Table 4")){table=it} },
                { CircuitNumber("Column ampacity (A)",base){base=it} })
            CircuitFieldPair(
                { CircuitSelect("Termination °C",terminal,listOf("60","75","90")){terminal=it} },
                { CircuitSelect("Insulation °C",insulation,listOf("60","75","90")){insulation=it} })
            CircuitFieldPair(
                { CircuitNumber("Ambient factor",ambient){ambient=it} },
                { CircuitNumber("Grouping factor",group){group=it} })
            OutlinedButton(onClick={showVD=!showVD},modifier=Modifier.fillMaxWidth()) {
                Text(if(showVD)"Hide voltage-drop inputs" else "Edit voltage-drop inputs")
            }
            if(showVD) {
                CircuitNumber("Selected area (circular mils)",cm){cm=it}
                CircuitNumber("K resistance factor (ohm·cmil/ft)",k){k=it}
                CircuitNumber("Maximum entered voltage drop %",dropLimit){dropLimit=it}
            }else{
                Text("VD sample: $cm circular mils, K $k, limit $dropLimit%. Open inputs to verify.",
                    style=MaterialTheme.typography.bodySmall,color=EWColors.muted)
            }
        }
        }
        if(currentStep==2) {
        val reviewedInput=lastInputs.takeIf{reviewIsCurrent}
        val reviewedResult=lastResults.takeIf{reviewIsCurrent}
        if(reviewedInput!=null && reviewedResult!=null) {
            CalculationPicture(CalculatedPicture("circuitOut","reviewed",mapOf(
                "voltageV" to reviewedInput.voltageV.toString(),"phases" to reviewedInput.phases.toString(),
                "loadA" to reviewedInput.loadA.toString(),"selectedOcpdA" to reviewedInput.selectedOcpdA.toString(),
                "oneWayLengthM" to reviewedInput.oneWayLengthM.toString(),
                "maxVoltageDropPercent" to reviewedInput.maxVoltageDropPercent.toString()),
                mapOf("design" to reviewedResult.designCurrentA,"ampacity" to reviewedResult.adjustedAmpacityA,
                    "dropV" to reviewedResult.voltageDropV,"dropPercent" to reviewedResult.voltageDropPercent)))
            CircuitReviewSummary(reviewedInput,reviewedResult)
            OutlinedButton(onClick={showWorked=!showWorked},modifier=Modifier.fillMaxWidth()) {
                Text(if(showWorked) "Hide worked calculation" else "Show worked calculation")
            }
            if(showWorked) CircuitInputCard("Worked calculation") {
                SelectionContainer {Text(result,style=MaterialTheme.typography.bodyMedium)}
            }
        } else CircuitInputCard("Review") {
            Text(if(lastInputs!=null) "Inputs changed. Review the current circuit to update results." else result,
                style=MaterialTheme.typography.bodyMedium)
        }
        if(reviewedInput!=null&&reviewedResult!=null) {
            Button(onClick={
                visualPayload=JSONObject().apply{
                    put("phases",reviewedInput.phases);put("cm",reviewedInput.circularMils)
                    put("voltage",reviewedInput.voltageV);put("load",reviewedInput.loadA)
                    put("design",reviewedResult.designCurrentA);put("ampacity",reviewedResult.adjustedAmpacityA)
                    put("vd",reviewedResult.voltageDropPercent);put("target",reviewedInput.maxVoltageDropPercent)
                    put("label",lastDescription);put("insulation",reviewedInput.insulationC)
                }.toString()
            },modifier=Modifier.fillMaxWidth()){Text("2D / 3D circuit visualization")}
        }
        visualPayload?.let { payload ->
            androidx.compose.ui.window.Dialog(onDismissRequest={visualPayload=null},
                properties=androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth=false)) {
                Surface(modifier=Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
                    Column(Modifier.fillMaxSize()) {
                        OutlinedButton(onClick={visualPayload=null},modifier=Modifier.fillMaxWidth()){Text("← Back to circuit")}
                        androidx.compose.ui.viewinterop.AndroidView(modifier=Modifier.weight(1f).fillMaxWidth(),factory={ctx ->
                            android.webkit.WebView(ctx).apply {
                                settings.javaScriptEnabled=true
                                settings.allowFileAccess=false
                                settings.allowContentAccess=false
                                settings.blockNetworkLoads=true
                                val html=ctx.assets.open("circuit-visual.html").bufferedReader().use{it.readText()}
                                    .replace("const supplied=null;","const supplied="+payload.replace("<","\\u003c")+";")
                                loadDataWithBaseURL(null,html,"text/html","UTF-8",null)
                            }
                        },onRelease={it.destroy()})
                    }
                }
            }
        }
        OutlinedButton(onClick = { showArchive = !showArchive },
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
            Text(if (showArchive) "Hide saved work and PDF options" else "Save result / open history / export PDF")
        }
        if (showArchive) CircuitInputCard("4 · Project worksheet archive") {
            Text("Saved revisions include full entered measurements, numeric results, code assumptions, timestamps and the worked explanation. Each save is a new revision, never an overwrite.",
                style=MaterialTheme.typography.bodySmall,color=EWColors.muted)
            CircuitNumber("Project",project,false){project=it}
            CircuitNumber("Worksheet title",worksheetTitle,false){worksheetTitle=it}
            CircuitNumber("Field notes / verification outstanding",fieldNotes,false){fieldNotes=it}
            Button(onClick={
                saveStatus=runCatching {
                    require(username.isNotBlank()){"Sign in before saving account-linked worksheets."}
                    val inputs=currentInputs()
                    val output=lastResults
                    require(lastInputs==inputs && output!=null &&
                        lastDescription==description && lastTable==table) {
                        "Calculate or review the current fields before saving; an earlier result may be stale."
                    }
                    val data=JSONObject().apply {
                        put("loadA",inputs.loadA);put("designMultiplier",inputs.designMultiplier)
                        put("voltageV",inputs.voltageV);put("phases",inputs.phases)
                        put("oneWayLengthM",inputs.oneWayLengthM);put("circularMils",inputs.circularMils)
                        put("kOhmCircularMilPerFoot",inputs.kOhmCircularMilPerFoot)
                        put("terminalColumnAmpacityA",inputs.terminalColumnAmpacityA)
                        put("terminalC",inputs.terminalC);put("insulationC",inputs.insulationC)
                        put("ambientFactor",inputs.ambientFactor);put("groupingFactor",inputs.groupingFactor)
                        put("selectedOcpdA",inputs.selectedOcpdA)
                        put("maxVoltageDropPercent",inputs.maxVoltageDropPercent)
                        put("conductorDescription",description);put("tableReference",table)
                    }
                    val numeric=JSONObject().apply {
                        put("designCurrentA",output.designCurrentA)
                        put("adjustedAmpacityA",output.adjustedAmpacityA)
                        put("conductorMarginA",output.conductorMarginA)
                        put("voltageDropV",output.voltageDropV)
                        put("voltageDropPercent",output.voltageDropPercent)
                        put("allowableDropV",output.allowableDropV)
                        put("minimumCircularMilsForDrop",output.minimumCircularMilsForDrop)
                        put("maximumOneWayLengthM",output.maximumOneWayLengthM)
                        put("ampacityArithmeticFits",output.ampacityArithmeticFits)
                        put("voltageDropArithmeticFits",output.voltageDropArithmeticFits)
                        put("protectionScreenFits",output.protectionScreenFits)
                        put("codeComplianceVerified",false)
                    }
                    val row=CircuitWorksheetStore.save(context,username,project,worksheetTitle,
                        fieldNotes,data,numeric,result)
                    savedRows=CircuitWorksheetStore.records(context,username)
                    "Saved "+row.optString("project")+" · "+row.optString("title")+
                        " · rev "+row.optInt("revision")+" (local first; sync on connection)."
                }.getOrElse{ "Not saved: "+(it.message?:"Storage unavailable.") }
            },modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)) {
                Text("Save new worksheet revision")
            }
            Text(saveStatus,style=MaterialTheme.typography.bodySmall,color=EWColors.warning)
            OutlinedButton(onClick={
                if(username.isNotBlank()) {
                    MobileAccountSync.schedule(context.applicationContext)
                    savedRows=CircuitWorksheetStore.records(context,username)
                    saveStatus="Showing current locally stored revisions. Account sync requested; tap Refresh after reconnection. " +
                        MobileAccountSync.status
                }else{
                    saveStatus="Sign in to refresh account-linked project revisions."
                }
            },modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)){
                Text("Refresh saved projects / request sync")
            }
            Text("Saved revisions for this project",style=MaterialTheme.typography.titleSmall)
            savedRows.filter{it.optString("project")==project.trim()}.take(15).forEach { row->
                OutlinedButton(
                    onClick={
                        val data=row.optJSONObject("inputs")
                        if(data!=null){
                            load=data.optString("loadA",load);voltage=data.optString("voltageV",voltage)
                            phases=data.optString("phases",phases);run=data.optString("oneWayLengthM",run)
                            device=data.optString("selectedOcpdA",device)
                            multiplier=data.optString("designMultiplier",multiplier)
                            description=data.optString("conductorDescription",description)
                            table=data.optString("tableReference",table)
                            terminal=data.optString("terminalC",terminal)
                            insulation=data.optString("insulationC",insulation)
                            base=data.optString("terminalColumnAmpacityA",base)
                            ambient=data.optString("ambientFactor",ambient)
                            group=data.optString("groupingFactor",group)
                            cm=data.optString("circularMils",cm)
                            k=data.optString("kOhmCircularMilPerFoot",k)
                            dropLimit=data.optString("maxVoltageDropPercent",dropLimit)
                            selectedRevision=row
                            worksheetTitle=row.optString("title",worksheetTitle)
                            fieldNotes=row.optJSONObject("assumptions")?.optString("notes").orEmpty()
                            result=row.optString("result")+"\\n\\nLoaded archived revision "+
                                row.optInt("revision")+". Recalculate before saving changes."
                            lastInputs=null;lastResults=null
                            saveStatus="Opened "+row.optString("title")+" rev "+row.optInt("revision")+
                                " from "+row.optString("saved")+"."
                        }
                    },
                    modifier=Modifier.fillMaxWidth()
                ) {
                    Text(row.optString("title")+" · rev "+row.optInt("revision")+" · "+
                        row.optString("saved").take(10))
                }
            }
            Text("PDF calculation report",style=MaterialTheme.typography.titleSmall)
            Text("Exports a saved revision, not unsaved inputs. The PDF includes the record ID, source assumptions, worked results and reviewer/signature lines.",
                style=MaterialTheme.typography.bodySmall,color=EWColors.muted)
            CircuitNumber("Client / employer (PDF)",pdfClient,false){pdfClient=it}
            CircuitNumber("Site / location (PDF)",pdfSite,false){pdfSite=it}
            CircuitNumber("Reviewer (optional)",pdfReviewer,false){pdfReviewer=it}
            Button(
                enabled=selectedRevision!=null,
                onClick={
                    try{
                        val row=requireNotNull(selectedRevision)
                        pendingPdf=CircuitWorksheetPdf.render(row,pdfClient,pdfSite,pdfReviewer)
                        val title=(row.optString("project")+"-"+
                            row.optString("title")+"-rev"+row.optInt("revision"))
                            .replace(Regex("[^A-Za-z0-9._-]"),"-")
                        savePdf.launch(title.take(90)+".pdf")
                    }catch(e:Exception){
                        pdfStatus="PDF creation failed: "+(e.message?:"Invalid saved record")
                    }
                },
                modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)
            ){Text("Export selected revision PDF")}
            Text(pdfStatus,style=MaterialTheme.typography.bodySmall,
                color=EWColors.warning)
        }
        }
        Text("Sample numbers are placeholders. Use verified equipment and conductor data. Special motor, transformer or other exceptions need a separate Code assessment.",
            color=EWColors.warning,style=MaterialTheme.typography.bodySmall)
        }
        Button(onClick={
            if(currentStep<2) currentStep++ else reviewCircuit()
        },modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)) {
            Text(when(currentStep){0->"Next · Conductor";1->"Next · Results";else->"Review circuit"})
        }
    }
}

/** Two short input fields per row where readable; stack at large font scales or narrow widths. */
@Composable
private fun CircuitFieldPair(first:@Composable ()->Unit,second:@Composable ()->Unit) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        if(CircuitWorkspacePolicy.pairedFields(maxWidth.value,LocalDensity.current.fontScale)) {
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                Box(Modifier.weight(1f)){first()}
                Box(Modifier.weight(1f)){second()}
            }
        } else Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {first();second()}
    }
}

@Composable
private fun CircuitInputCard(title:String,content:@Composable ColumnScope.()->Unit) {
    Card(modifier=Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(
        containerColor=EWColors.card)) {
        Column(Modifier.padding(14.dp),verticalArrangement=Arrangement.spacedBy(9.dp)){
            Text(title,style=MaterialTheme.typography.titleMedium,fontWeight=FontWeight.Bold)
            content()
        }
    }
}

@Composable
private fun CircuitNumber(label:String,value:String,numeric:Boolean=true,update:(String)->Unit){
    OutlinedTextField(value=value,onValueChange=update,label={Text(label)},
        modifier=Modifier.fillMaxWidth(),singleLine=true,
        keyboardOptions=KeyboardOptions(
            keyboardType=if(numeric)KeyboardType.Decimal else KeyboardType.Text))
}
@Composable
private fun CircuitSelect(label:String,value:String,options:List<String>,update:(String)->Unit){
    var expanded by remember {mutableStateOf(false)}
    Column(verticalArrangement=Arrangement.spacedBy(4.dp)){
        Text(label,style=MaterialTheme.typography.labelMedium,color=EWColors.muted)
        Box(Modifier.fillMaxWidth()){
            OutlinedButton(onClick={expanded=true},
                modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)){Text(value)}
            DropdownMenu(expanded=expanded,onDismissRequest={expanded=false}){
                options.forEach{choice->
                    DropdownMenuItem(text={Text(choice)},onClick={expanded=false;update(choice)})
                }
            }
        }
    }
}
