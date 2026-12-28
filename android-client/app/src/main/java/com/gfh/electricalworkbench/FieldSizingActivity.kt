package com.gfh.electricalworkbench

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.input.KeyboardType
import java.util.Locale
import kotlin.math.*

/** Native, local-first field sizing worksheets (no WebView or network dependency). */
class FieldSizingActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        EWColors.load(this)
        setContent {
            ElectricalUiTheme {
                var tab by remember { mutableStateOf(intent.getStringExtra("toolTab") ?: "Pull box") }
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                    contentColor = MaterialTheme.colorScheme.onBackground
                ) {
                    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(12.dp),verticalArrangement=Arrangement.spacedBy(9.dp)) {
                        if (intent.getBooleanExtra("singleTool",false)) {
                            OutlinedButton(onClick={finish()}) { Text("← Back to tools") }
                        } else {
                            Text("Field tools",style=MaterialTheme.typography.titleLarge)
                            FieldDropdown(
                                "Choose a field tool", tab,
                                listOf("Pull box", "Bender", "Fabrication", "Calibration", "Troubleshooting")
                            ) { tab = it }
                        }
                        when(tab) {
                            "Pull box" -> PullBoxMobile()
                            "Fabrication" -> ConduitFabricationMobile()
                            "Calibration" -> BenderCalibrationMobile()
                            "Troubleshooting" -> TroubleshootingKnowledgeMobile()
                            else -> BenderMobile()
                        }
                        Text("Advisory worksheets. Verify the applicable CEC/OESC edition, manufacturer instructions, actual conduit and cable details, and AHJ requirements.",color=EWColors.muted,style=MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}
private data class PipeEntry(val wall:String,val size:Int)
private val sizes=listOf(16,21,27,35,41,53,63,78,91,103,129,155)
private val walls=listOf("Left","Right","Top","Bottom","Back")
private val layouts=listOf("Straight","Angle","U","Mixed","Back wall","Splice review")
private fun defaultPipes(t:String):List<PipeEntry> = when(t) {
    "Straight"->listOf(PipeEntry("Left",53),PipeEntry("Right",53))
    "Angle"->listOf(PipeEntry("Left",53),PipeEntry("Bottom",53))
    "U"->listOf(PipeEntry("Bottom",53),PipeEntry("Bottom",53))
    "Mixed"->listOf(PipeEntry("Left",53),PipeEntry("Right",53),PipeEntry("Bottom",35))
    "Back wall"->listOf(PipeEntry("Back",53))
    else->listOf(PipeEntry("Left",35),PipeEntry("Top",35))
}
@Composable private fun FieldDropdown(label:String,value:String,choices:List<String>,change:(String)->Unit) {
    var expanded by remember { mutableStateOf(false) }
    Column {
        Text(label,style=MaterialTheme.typography.labelMedium,color=EWColors.muted)
        Box(Modifier.fillMaxWidth()) {
            OutlinedButton(onClick={expanded=true},modifier=Modifier.fillMaxWidth()){Text(value+" ▾")}
            DropdownMenu(expanded=expanded,onDismissRequest={expanded=false}) {
                choices.forEach { choice ->
                    DropdownMenuItem(text={Text(choice)},onClick={expanded=false;change(choice)})
                }
            }
        }
    }
}
@Composable private fun NumberInput(label:String,value:String,change:(String)->Unit) {
    OutlinedTextField(value=value,onValueChange=change,label={Text(label)},modifier=Modifier.fillMaxWidth(),singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
}
@Composable private fun PullBoxMobile() {
    var layout by remember { mutableStateOf("Straight") }
    var wall by remember { mutableStateOf("Left") }
    var trade by remember { mutableStateOf("53") }
    var od by remember { mutableStateOf("20") }
    var units by remember { mutableStateOf("mm") }
    val entries=remember { mutableStateListOf<PipeEntry>().also{it.addAll(defaultPipes("Straight"))} }
    var results by remember { mutableStateOf("Choose layout and calculate.") }
    Text("Pull-box dimensions · CEC 2024 Rule 12-3036",style=MaterialTheme.typography.titleLarge)
    Text("Applies to boxes with insulated No. 4 AWG or larger conductors. Enter Canadian conduit TRADE sizes in millimetres.")
    FieldDropdown("Pull arrangement",layout,layouts) { layout=it;entries.clear();entries.addAll(defaultPipes(it));results="Calculate new arrangement." }
    FieldDropdown("Results",units,listOf("mm","in")){units=it}
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
        FieldDropdown("Entry wall",wall,walls){wall=it}
        FieldDropdown("Trade size",trade,sizes.map{it.toString()}){trade=it}
    }
    Button(onClick={entries.add(PipeEntry(wall,trade.toInt()))}){Text("Add entry")}
    entries.forEachIndexed { i,p ->
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){
            Text(p.wall+" wall · "+p.size+" mm trade",Modifier.weight(1f).padding(top=12.dp))
            OutlinedButton(onClick={entries.removeAt(i)}){Text("Remove")}
        }
    }
    NumberInput("Largest insulated conductor OD in mm (back-wall entry)",od){od=it}
    Button(onClick={results=runCatching{pullBoxMath(entries.toList(),layout,units,NumberEntry.read("Conductor OD",od))}.getOrElse{"Check inputs: "+it.message}},modifier=Modifier.fillMaxWidth()){Text("Calculate box dimensions")}
    Text(results,style=MaterialTheme.typography.bodyMedium)
    if(results.startsWith("MINIMUM")) FlagResult("native-pull-box","Pull-box dimensions",listOf("Arrangement" to layout,"Conductor OD (mm)" to od)+entries.mapIndexed{i,p->"Entry "+(i+1) to p.wall+" wall, "+p.size+" mm"},results)
    Text("Nearest-edge spacing between entries containing the SAME conductor: at least 6 × the larger conduit trade size. Confirm fitting room, bend radius, access and splice volume independently.",color=EWColors.warning)
}
private fun mmString(x:Double,unit:String):String {
    if(!x.isFinite())return "Not determined"
    return if(unit=="in")String.format(Locale.CANADA,"%.2f in (%.0f mm)",x/25.4,x)
           else String.format(Locale.CANADA,"%.0f mm (%.2f in)",x,x/25.4)
}
private fun pullBoxMath(entries:List<PipeEntry>,type:String,u:String,od:Double):String {
    require(entries.isNotEmpty()){"Add raceways."}
    val group=walls.associateWith{key->entries.filter{it.wall==key}.map{it.size}}
    var x=Double.NaN;var y=Double.NaN;var z=Double.NaN
    val explanations=mutableListOf<String>()
    fun greater(old:Double,n:Double):Double=max(if(old.isNaN())0.0 else old,n)
    if(type=="Straight"||type=="Mixed"){
        val l=group.getValue("Left");val r=group.getValue("Right")
        if(l.isNotEmpty()&&r.isNotEmpty()){
            val biggest=(l+r).max();x=greater(x,8.0*biggest)
            explanations.add("Left↔right straight: 8 × "+biggest+" = "+mmString(8.0*biggest,u))
        }
        val top=group.getValue("Top");val bottom=group.getValue("Bottom")
        if(top.isNotEmpty()&&bottom.isNotEmpty()){
            val biggest=(top+bottom).max();y=greater(y,8.0*biggest)
            explanations.add("Top↔bottom straight: 8 × "+biggest+" = "+mmString(8.0*biggest,u))
        }
    }
    if(type in listOf("Angle","U","Mixed","Splice review")){
        listOf("Left","Right","Top","Bottom").forEach { wall ->
            val a=group.getValue(wall)
            if(a.isNotEmpty()){
                val largest=a.max();val other=a.sum()-largest;val v=6.0*largest+other
                if(wall=="Left"||wall=="Right")x=greater(x,v)else y=greater(y,v)
                explanations.add(wall+" wall: 6 × "+largest+" + "+other+" = "+mmString(v,u))
            }
        }
        if(type=="U"){
            val pairWall=walls.firstOrNull{group.getValue(it).size>=2 && it!="Back"}
            if(pairWall!=null){
                val p=group.getValue(pairWall).take(2)
                val span=p.sum()+6.0*p.max()
                if(pairWall=="Top"||pairWall=="Bottom")x=greater(x,span)else y=greater(y,span)
                explanations.add("U-pair opening span to maintain nearest-edge separation: "+mmString(span,u)+" (before edge/fitting clearance).")
            }
        }
        explanations.add("Same-conductor entry/exit nearest-edge separation: 6 × larger trade size.")
    }
    if(type=="Back wall"||group.getValue("Back").isNotEmpty()){
        require(group.getValue("Back").isNotEmpty()){"Add a Back-wall conduit."}
        require(od.isFinite()&&od>0){"Specify actual insulated conductor OD."}
        val big=group.getValue("Back").max();z=big+6*od
        explanations.add("Back wall → front removable cover: "+big+" + 6 × "+od+" = "+mmString(z,u))
    }
    if(type=="Splice review")explanations.add("Splices: check Rule 12-3034, usable volume, connectors and conductor bending; this is only a geometry screen.")
    return "MINIMUM INSIDE DIMENSIONS\nLeft↔right: "+mmString(x,u)+"\nTop↔bottom: "+mmString(y,u)+
        "\nBack→cover: "+mmString(z,u)+"\n\n"+explanations.joinToString("\n")+
        "\n\nNot determined does not mean 0. Verify physical fit and installation requirements."
}
internal const val NINETY_ARROW="ARROW · subtract deduct"
internal const val NINETY_STAR="STAR · no deduct"
/** Pencil mark for one 90°, from the end (or finished bend) it is measured from. STAR is the back of the bend; ARROW needs the shoe deduct. */
internal fun ninetyMarkPosition(distance:Double,star:Boolean,deduct:Double):Double {
    require(distance.isFinite()&&distance>0){"Enter a positive bend distance."}
    if(star)return distance
    require(deduct.isFinite()&&deduct>0){"Enter the verified deduct stamped or measured on your bender."}
    require(distance>deduct){"The distance must be longer than your actual shoe deduct for an ARROW mark."}
    return distance-deduct
}
@Composable private fun BendHookFacingCards(bend: String, angle: String, saddleMethod: String, firstStar: Boolean, secondStar: Boolean) {
    val firstNinety = if (firstStar)
        Triple("MARK A · STAR", "HOOK FACES RIGHT →", "First 90°: hook AWAY from the measured stub end. Full stub height, no deduct.")
    else Triple("MARK A · ARROW", "← HOOK FACES LEFT", "First 90°: hook toward the measured stub end.")
    val verifiedSaddle = saddleMethod.startsWith("Traditional") && (angle == "30" || angle == "45")
    // LEFT / RIGHT are fixed to the straight-stock tape zero, not the user's walking position.
    val cards: List<Triple<String, String, String>> = when (bend) {
        "Offset", "Rolling offset" -> listOf(
            Triple("MARK A · ARROW", "← HOOK FACES LEFT", "Away from mark B; toward the tape-zero end."),
            Triple("MARK B · ARROW", "← HOOK FACES LEFT", "Klein-style floor-to-air return: flip bender and rotate conduit in cradle; preserve the original bending plane.")
        )
        "90° stub" -> listOf(
            firstNinety
        )
        "Back-to-back 90s" -> listOf(
            firstNinety,
            if (secondStar) Triple("MARK B · STAR (RELATIVE)", "HOOK FACES RIGHT →", "Second 90°: hook toward remaining free end. Measure B from BACK of completed first 90°, not from straight-stock zero.")
            else Triple("MARK B · ARROW (RELATIVE)", "← HOOK FACES LEFT", "Second 90°: hook toward the FIRST BEND. Measure B (deduct subtracted) from BACK of completed first 90°. The first leg swings up toward you.")
        )
        "Kicked 90°" -> listOf(
            firstNinety,
            Triple("KICK MARK · MANUAL", "? VERIFY HOOK DIRECTION", "Choose a physical kick mark and tool direction from the shoe and job layout, not rise alone.")
        )
        "Three-point saddle" -> listOf(
            Triple("MARK B · CENTRE NOTCH · FIRST", "? VERIFY HOOK DIRECTION", "Align the actual centre notch and check the manufacturer's shoe orientation."),
            Triple("MARK A · OUTER ARROW · SECOND", if(verifiedSaddle) "HOOK FACES RIGHT →" else "? VERIFY HOOK DIRECTION", "Outside return: toward centre mark B only for the documented Klein-style method."),
            Triple("MARK C · OUTER ARROW · THIRD", if(verifiedSaddle) "← HOOK FACES LEFT" else "? VERIFY HOOK DIRECTION", "Outside return: toward centre mark B only for the documented Klein-style method.")
        )
        "Four-point saddle" -> listOf("A", "B", "C", "D").map { mark ->
            Triple("MARK $mark · GEOMETRY ONLY", "? VERIFY HOOK DIRECTION", "Physical arrow placement and hook facing require a tool-specific four-point layout.")
        }
        else -> emptyList()
    }
    Text("HOOK FACING · EVERY BEND MARK", style = MaterialTheme.typography.titleMedium)
    Text("LEFT ← is the original tape-zero end of straight conduit. RIGHT → is the far end. Direction is separate from flipping the tool or rolling the conduit.", style = MaterialTheme.typography.bodySmall)
    cards.forEach { (mark, direction, note) ->
        OutlinedCard(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp)) {
                Text(mark, style = MaterialTheme.typography.labelLarge)
                Text(direction, style = MaterialTheme.typography.titleLarge)
                Text(note, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

/** Compact, offline measurement instructions. A job dimension is NOT a bender mark. */
@Composable private fun BendMeasureGuide(type:String) {
    val (datum,steps)=when(type) {
        "Offset" -> "0 ─────────→ critical reference line" to listOf(
            "From one square conduit end (tape 0), measure to your chosen critical-bend reference line.",
            "Rise ↑ = perpendicular change from starting to final conduit CENTRELINE, with clearance.",
            "Enter each bend angle. The app calculates both ARROW tape marks from the same end."
        )
        "Rolling offset" -> "0 ─────────→ reference line" to listOf(
            "From tape zero, measure along the run to your reference line.",
            "Rise ↑ = vertical shift. Roll ↔ = SIDEWAYS shift. Measure these separately, not diagonally.",
            "The calculator combines rise and roll into the true offset before setting ARROW marks."
        )
        "90° stub" -> "TAPE 0 = end that becomes the short stub" to listOf(
            "Measure the required FINISHED stub height from the short end.",
            "Read the real take-up/deduct on your shoe, or use your saved test-bend calibration.",
            "ARROW mark = finished stub height − actual deduct. STAR mark = full stub height, no deduct, hook turned the other way."
        )
        "Back-to-back 90s" -> "FIRST: short end → 90. SECOND: from BACK of first bend" to listOf(
            "Measure the first finished 90 stub from its short end. Subtract the deduct for ARROW, not for STAR.",
            "Bend the first 90. Only then measure the second spacing from the BACK of that bend.",
            "STAR uses the full spacing; ARROW subtracts the deduct. Never use the original end datum for the second 90."
        )
        "Three-point saddle" -> "0 ─────────→ CENTRE of obstacle" to listOf(
            "Measure along the straight run from tape 0 to the obstruction CENTRE.",
            "Height ↑ = required centreline lift over the obstruction, including clearance.",
            "Verify your exact shoe supports centre NOTCH and two outer ARROW marks."
        )
        "Four-point saddle" -> "0 ─────────→ NEAR FACE of obstacle" to listOf(
            "Measure tape 0 to the near face; then measure the obstacle WIDTH along the run.",
            "Measure the perpendicular clearance rise above the starting centreline.",
            "This is geometric planning; do not use unverified preview points as shoe marks."
        )
        "Kicked 90°" -> "0 → first 90 | kick point needs a second job reference" to listOf(
            "Measure the first finished stub and use your exact 90° deduct.",
            "Measure required kick rise ↑ and choose the kick angle.",
            "Rise alone does NOT establish the kick pencil mark. Lay it out from a measured datum."
        )
        else -> "Choose a bend and measure from a known datum." to listOf(
            "Use a consistent tape-zero end for the job layout.",
            "Measure perpendicular rises separately from distances along the run.",
            "Confirm the shoe's physical ARROW/STAR/NOTCH alignment before bending."
        )
    }
    var showMeasureSteps by remember(type) { mutableStateOf(false) }
    OutlinedCard(modifier=Modifier.fillMaxWidth()) {
        Column(Modifier.padding(11.dp),verticalArrangement=Arrangement.spacedBy(5.dp)) {
            Text("MEASUREMENT DATUM",color=EWColors.primary,fontSize=12.sp,fontWeight=androidx.compose.ui.text.font.FontWeight.Bold)
            Text(datum,color=EWColors.text,fontSize=14.sp,fontWeight=androidx.compose.ui.text.font.FontWeight.Bold)
            OutlinedButton(onClick={showMeasureSteps=!showMeasureSteps},
                modifier=Modifier.fillMaxWidth()) {
                Text(if(showMeasureSteps) "Hide measurement steps" else "How to measure this bend ▾")
            }
            if(showMeasureSteps) steps.forEachIndexed { index,item ->
                Text("${index+1}. $item",color=EWColors.muted,fontSize=13.sp,lineHeight=18.sp)
            }
            if(showMeasureSteps) Text("Job dimensions are not shoe alignment marks.",color=EWColors.warning,fontSize=12.sp)
        }
    }
}
internal fun bendLength(raw:String,inches:Boolean):Double? {
    var s=raw.trim().replace("″","").replace("\"","").replace("−","-").trim()
    for((glyph,fraction) in mapOf("¼" to "1/4","½" to "1/2","¾" to "3/4","⅛" to "1/8","⅜" to "3/8","⅝" to "5/8","⅞" to "7/8")) s=s.replace(glyph," $fraction")
    s=s.trim().replace(Regex("\\s*/\\s*"),"/")
    NumberEntry.parse(s)?.let{return it}
    if(!inches)return null
    val m=Regex("^([+-]?)(?:(\\d+)[ -]+)?(\\d+)/(\\d+)$").matchEntire(s)?:return null
    val d=m.groupValues[4].toDoubleOrNull()?:return null
    if(d<=0)return null
    return (((m.groupValues[2].toDoubleOrNull()?:0.0)+(m.groupValues[3].toDoubleOrNull()?:return null)/d)*if(m.groupValues[1]=="-") -1 else 1).takeIf{it.isFinite()}
}
private fun bendEntry(value:Double,inches:Boolean):String {
    if(inches && value.isFinite() && abs(value)<1000000) for(d in listOf(2,4,8,16,32,64)){
        val ticks=round(abs(value)*d).toLong()
        if(abs(abs(value)*d-ticks)<1e-8){val w=ticks/d;val p=ticks%d;return (if(value<0)"-" else "")+if(p==0L)w.toString() else (if(w>0)"$w " else "")+"$p/$d"}
    }
    return String.format(Locale.ROOT,"%.6f",value).trimEnd('0').trimEnd('.')
}
@Composable private fun BendMeasureField(label:String,detail:String,value:String,change:(String)->Unit) {
    Column(Modifier.fillMaxWidth(),verticalArrangement=Arrangement.spacedBy(2.dp)) {
        OutlinedTextField(value=value,onValueChange=change,label={Text(label)},modifier=Modifier.fillMaxWidth(),singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=if(label.contains("(in)")) KeyboardType.Text else KeyboardType.Decimal),placeholder={Text(if(label.contains("(in)")) "5/8 or 27 1/2" else "mm")})
        Text(detail,color=EWColors.muted,fontSize=11.sp,lineHeight=14.sp,maxLines=1)
    }
}

private val bends=listOf("Offset","Rolling offset","90° stub","Three-point saddle","Four-point saddle","Back-to-back 90s","Kicked 90°")
@Composable private fun BenderMobile() {
    val context=LocalContext.current
    var bend by remember{mutableStateOf("Offset")}
    var units by remember{mutableStateOf("mm")}
    var angle by remember{mutableStateOf("30")}
    var rise by remember{mutableStateOf("")}
    var roll by remember{mutableStateOf("")}
    var distance by remember{mutableStateOf("")}
    var stub by remember{mutableStateOf("")}
    var takeup by remember{mutableStateOf("")}
    var width by remember{mutableStateOf("")}
    var centre by remember{mutableStateOf("")}
    var minimumShoeGap by remember { mutableStateOf("") }
    var result by remember{mutableStateOf("Select a bend and calculate marks.") }
    var offsetReference by remember { mutableStateOf("Near bend critical") }
    var saddleMethod by remember { mutableStateOf("Traditional notch & outer arrow") }
    var precision by remember { mutableStateOf("1 mm") }
    var firstNinety by remember { mutableStateOf(NINETY_ARROW) }
    var secondNinety by remember { mutableStateOf(NINETY_STAR) }
    var showMoreOptions by remember { mutableStateOf(false) }
    var showOrientationDetails by remember { mutableStateOf(false) }
    var showResultSteps by remember { mutableStateOf(false) }
    var showMeasureHelp by remember { mutableStateOf(false) }
    Text("Measure → Mark → Bend",fontSize=19.sp,fontWeight=androidx.compose.ui.text.font.FontWeight.Bold)
    FieldDropdown("Bend",bend,bends){bend=it}
    FieldDropdown("Input units",units,listOf("mm","in")){next->
        if(next!=units){
            val factor=if(next=="in")1/25.4 else 25.4
            fun cv(s:String)=bendLength(s,units=="in")?.let{bendEntry(it*factor,next=="in")}?:s
            rise=cv(rise);roll=cv(roll);distance=cv(distance);stub=cv(stub);takeup=cv(takeup);width=cv(width);centre=cv(centre);minimumShoeGap=cv(minimumShoeGap);units=next
            precision=if(next=="in")"1/16 in" else "1 mm"
        }
    }
    if(bend!="90° stub"&&bend!="Back-to-back 90s")FieldDropdown("Bend angle",angle,listOf("10","15","22.5","30","45","60")){angle=it}
    if(bend=="Three-point saddle")FieldDropdown("Saddle marking method",saddleMethod,listOf("Traditional notch & outer arrow","Geometric bend centres ONLY")){saddleMethod=it}
    if(bend in listOf("Offset","Rolling offset","Three-point saddle","Four-point saddle","Kicked 90°"))
        BendMeasureField("Rise / lift ("+units+")",
            if(bend=="Kicked 90°") "Required kick rise, measured perpendicular to the existing run."
            else "Required CENTRELINE rise, measured perpendicular to the original run.",rise){rise=it}
    if(bend=="Offset") Text("Box offset: 3/8–1/2 in is a common starting rise, not the knockout size. Measure connector and conduit centrelines; check the relaxed bend on scrap.",color=EWColors.muted,fontSize=12.sp)
    if(bend=="Rolling offset") BendMeasureField("Sideways roll ("+units+")","Horizontal sideways shift; do not enter the diagonal.",roll){roll=it}
    if(bend in listOf("Offset","Rolling offset","Four-point saddle"))
        BendMeasureField("Distance from tape 0 ("+units+")",
            if(bend=="Four-point saddle") "Along the run to the NEAR FACE of the obstacle."
            else "Along the run to your chosen critical-bend reference line.",distance){distance=it}
    val firstStar=firstNinety==NINETY_STAR
    val secondStar=secondNinety==NINETY_STAR
    val changedMark="Mark choice changed. Calculate the tape marks again."
    if(bend in listOf("90° stub","Back-to-back 90s","Kicked 90°")){
        FieldDropdown(if(bend=="Back-to-back 90s")"First 90° · line up with" else "Line up the 90° with",firstNinety,listOf(NINETY_ARROW,NINETY_STAR)){firstNinety=it;result=changedMark}
        if(bend=="Back-to-back 90s")
            FieldDropdown("Second 90° · line up with",secondNinety,listOf(NINETY_STAR,NINETY_ARROW)){secondNinety=it;result=changedMark}
        BendMeasureField("Finished 90 stub ("+units+")","From the short end to the finished back-of-90 reference.",stub){stub=it}
        if(!firstStar||(bend=="Back-to-back 90s"&&!secondStar)) {
        BendMeasureField("Your shoe deduct ("+units+")","Read from the shoe or measure with a scrap 90; do not assume a default.",takeup){takeup=it}
         OutlinedButton(onClick={
             val saved=LocalBenderCalibration.measured(context,"deduct",units)
             if(saved==null) result="No saved shoe deduct. Open Bender Calibration, measure a 90° test stub and save it."
             else {takeup=bendEntry(saved,units=="in");result="Loaded "+LocalBenderCalibration.description(context)+". Confirm this is the same physical bender and conduit."}
         },modifier=Modifier.fillMaxWidth()) { Text("Use saved bender calibration") }
        }
    }
    if(bend=="Three-point saddle") BendMeasureField("Obstacle CENTRE from tape 0 ("+units+")","Measure along the straight run to the obstruction centre.",centre){centre=it}
    if(bend in listOf("Four-point saddle","Back-to-back 90s"))
        BendMeasureField(if(bend=="Back-to-back 90s")"Back-to-back distance ("+units+")" else "Obstacle width ("+units+")",
            if(bend=="Back-to-back 90s")"Between the BACKS of the two finished 90s." else "Measure along the conduit run, including intended clearances.",width){width=it}
    OutlinedButton(onClick={showMeasureHelp=!showMeasureHelp},modifier=Modifier.fillMaxWidth()) {
        Text(if(showMeasureHelp) "Hide measurement help" else "Help measuring this bend")
    }
    if(showMeasureHelp) {
        BendMeasureGuide(bend)
        Text("Enter actual job measurements. No sample dimensions are prefilled.",color=EWColors.muted,fontSize=12.sp)
    }
    OutlinedButton(onClick = { showMoreOptions = !showMoreOptions }, modifier = Modifier.fillMaxWidth()) {
        Text(if (showMoreOptions) "Hide additional settings ▲" else "More options · precision, references & shoe spacing ▼")
    }
    if (showMoreOptions) {
        Text("Stock limit · "+if(units=="mm")"3,048 mm (10 ft)" else "120 in (10 ft)",color=EWColors.muted,fontSize=12.sp)
        FieldDropdown("Tape rounding",precision,if(units=="mm")listOf("Exact","1 mm","5 mm") else listOf("Exact","1/16 in","1/8 in","1/4 in")) { precision=it }
        if (bend in listOf("Offset","Rolling offset"))
            FieldDropdown("Obstacle reference",offsetReference,listOf("Near bend critical","Far bend critical")) { offsetReference=it }
        if (bend in listOf("Offset","Rolling offset","Three-point saddle","Four-point saddle")) {
            BendMeasureField("Verified minimum spacing for YOUR bender ("+units+")","Optional measured shoe clearance",minimumShoeGap) { minimumShoeGap=it }
            Text("Unknown spacing means clearance NOT VERIFIED. Do not assume a tight bend fits.",style=MaterialTheme.typography.bodySmall)
        }
        if (bend in listOf("90° stub","Back-to-back 90s","Kicked 90°"))
            Text("Typical examples are 1/2 EMT 5 in, 3/4 EMT 6 in and 1 EMT 8 in. Use the deduct stamped or measured on YOUR shoe.",style=MaterialTheme.typography.bodySmall)
    }
    Button(onClick={
        result=runCatching{
            val gap=if(minimumShoeGap.isBlank())null
                    else bendLength(minimumShoeGap,units=="in")?:error("Enter a valid shoe gap, or leave blank.")
            fun length(s:String):Double=if(s.isBlank())0.0 else bendLength(s,units=="in")?:error("Invalid dimension. Use 5/8 or 27 1/2 in inch mode.")
            bendMath(bend,units,angle.toDouble(),length(rise),length(roll),
                     length(distance),length(stub),length(takeup),
                     length(width),length(centre),offsetReference,saddleMethod,precision,gap,firstStar,secondStar)
        }
            .getOrElse{"Check inputs: "+it.message}
    },modifier=Modifier.fillMaxWidth()){Text("Calculate tape marks")}
    OutlinedCard(modifier=Modifier.fillMaxWidth()) {
        Column(Modifier.padding(11.dp),verticalArrangement=Arrangement.spacedBy(7.dp)) {
            Text("TAPE MARKS",style=MaterialTheme.typography.labelLarge,color=EWColors.primary)
            val important=result.lines().filter { line ->
                listOf("A near mark:","B far mark:","First arrow mark:","A / B / C:",
                       "First star mark:","A/B/C/D:","MARK A","MARK B","KICK MARK:","Back of first 90",
                       "Side spacing:","Spacing:","Center ","True offset:").any { line.startsWith(it) }
            }
            val summary=if(result.startsWith("10 FT EMT")&&important.isNotEmpty())
                important.take(7).joinToString("\n")
                else result.lineSequence().take(3).joinToString("\n")
            Text(summary,color=EWColors.text,fontSize=15.sp,lineHeight=22.sp)
            if(result.startsWith("10 FT EMT")) {
                OutlinedButton(onClick={showResultSteps=!showResultSteps},
                    modifier=Modifier.fillMaxWidth()) {
                    Text(if(showResultSteps)"Hide bending instructions" else "How to bend this · steps and shoe directions")
                }
                if(showResultSteps) Text(result,color=EWColors.text,fontSize=13.sp,lineHeight=19.sp)
            }
        }
    }
    if(result.startsWith("10 FT EMT")) FlagResult("native-bender","Conduit bender · "+bend,listOf("Units" to units,"Angle (°)" to angle,"Rise" to rise,"Roll" to roll,"Distance" to distance,"Stub" to stub,
        "Deduct" to takeup,"Width" to width,"Centre" to centre,"Minimum shoe gap" to minimumShoeGap,"First 90° mark" to firstNinety,"Second 90° mark" to secondNinety,"Saddle method" to saddleMethod,"Reference" to offsetReference,"Rounding" to precision),result)
    OutlinedButton(onClick = { showOrientationDetails = !showOrientationDetails },modifier=Modifier.fillMaxWidth()) {
        Text(if(showOrientationDetails) "Hide hook-facing guide ▲" else "Show hook facing for each bend ▼")
    }
    if(showOrientationDetails) BendHookFacingCards(bend,angle,saddleMethod,firstStar,secondStar)
    Text("Verify shoe marks, springback, bend plane and clearance with your actual bender.",color=EWColors.warning,fontSize=12.sp)
}
internal fun bendMath(type:String,u:String,angle:Double,rise:Double,roll:Double,dist:Double,stub:Double,takeup:Double,width:Double,centre:Double,offsetReference:String,saddleMethod:String,precision:String,minShoeGap:Double?,firstStar:Boolean=false,secondStar:Boolean=true):String {
    require(angle.isFinite()&&angle>0&&angle<90){"Angle must be between 0° and 90°."}
    require(listOf(rise,roll,dist,stub,takeup,width,centre).all{it.isFinite()&&it>=0}){"Measurements must be finite and nonnegative."}
    val radians=Math.toRadians(angle);val mult=1/sin(radians)
    val stock=if(u=="mm")3048.0 else 120.0
    require(minShoeGap==null||(minShoeGap.isFinite()&&minShoeGap>=0)){"Minimum shoe spacing must be zero or greater."}
    fun f(x:Double):String=mobileBendMeasure(x,u,precision)
    fun checkMarks(vararg marks:Double) {
        require(marks.all { it.isFinite()&&it>=0&&it<=stock+0.000001 }) {
            "CALCULATION NOT POSSIBLE on one 10 ft EMT: at least one mark lies outside "+f(stock)+" of stock."
        }
        val markPositions=marks.sorted()
        for(i in 1 until markPositions.size) require(markPositions[i]-markPositions[i-1]>0.000001) {
            "BENDS TOO CLOSE: physical shoe marks overlap; increase the bend spacing."
        }
        if(minShoeGap!=null&&minShoeGap>0) {
            val sorted=marks.sorted()
            for(i in 1 until sorted.size) require(sorted[i]-sorted[i-1]+0.000001>=minShoeGap) {
                "BENDS TOO CLOSE: "+f(sorted[i]-sorted[i-1])+" between marks is less than your shoe's "+f(minShoeGap)+" minimum."
            }
        }
    }
    val output=when(type) {
        "Offset","Rolling offset"->{
            require(rise>0&&dist>0&&roll>=0){"Rise and reference must be positive."}
            val h=if(type=="Rolling offset")hypot(rise,roll)else rise
            val spacing=h*mult;val shrink=h*tan(radians/2)
            val a=if(offsetReference.startsWith("Far"))dist+shrink-spacing else dist+shrink
            val b=a+spacing
            require(a>=0){"Lead is too short for the calculated mark."}
            checkMarks(a,b)
            (if(type=="Rolling offset")"True offset: "+f(h)+"\nRotate plane from vertical: "+String.format(Locale.CANADA,"%.1f",Math.toDegrees(atan2(roll,rise)))+"°\n" else "")+
            "Critical reference: "+offsetReference+"\nMultiplier: "+String.format(Locale.CANADA,"%.3f",mult)+"\nSpacing: "+f(spacing)+"\nEstimated geometric shrink: "+f(shrink)+
            "\nA near mark: "+f(a)+"\nB far mark: "+f(b)+"\n\n"+
            "HOOK FACING BY MARK:\nA · ARROW · ← HOOK toward tape zero.\nB · ARROW · ← HOOK after bender flip / cradle rotation (Klein method).\n\n1. Mark the reference end, A and B.\n2. Align shoe ARROW to A; bend "+angle+"°.\n3. Flip bender and rotate conduit 180° IN ITS CRADLE as the shoe specifies; align ARROW at B and keep the bend plane unchanged.\n4. Check both ends are parallel; verify rise, roll and obstacle clearance."
        }
        "90° stub","Back-to-back 90s","Kicked 90°"->{
            val first=ninetyMarkPosition(stub,firstStar,takeup)
            checkMarks(first)
            require(stub<=stock){"CALCULATION NOT POSSIBLE: desired stub "+f(stub)+" is longer than the 10 ft stock "+f(stock)+"."}
            var steps=if(firstStar)"First star mark: "+f(first)+"\nMARK A · STAR · HOOK FACES RIGHT → away from the measured end. No deduct.\n1. Measure the full stub height from the square reference end.\n2. Align bender STAR (back of 90) and bend a 90° with steady foot pressure. The other leg lifts off the floor; check you have room.\n3. Check finished stub and springback."
                else "First arrow mark: "+f(first)+"\nMARK A · ARROW · ← HOOK toward original datum / short end.\n1. Measure from square reference end to arrow mark.\n2. Align bender ARROW and bend a 90° with steady foot pressure.\n3. Check finished stub and springback."
            if(type=="Back-to-back 90s"){
                require(width>0){"Back-to-back distance required."}
                require(width<=stock){"CALCULATION NOT POSSIBLE: second 90 relative reference exceeds 10 ft stock."}
                val second=ninetyMarkPosition(width,secondStar,takeup)
                steps+=if(!secondStar)"\nMARK B · ARROW · ← HOOK FACES LEFT toward the FIRST BEND.\nBack of first 90° to second ARROW mark: "+f(second)+" (deduct already subtracted).\n4. Measure from the back of the first completed 90°, not the original end; align ARROW there.\n5. The first leg swings up toward you: keep clear. Bend in one plane, verify leg separation."
                else "\nMARK B · STAR · HOOK FACES RIGHT → toward remaining free end (Klein method).\nBack of first 90° to second STAR reference: "+f(width)+" (adjust for shoe if instructed).\n4. Measure from the back of the first completed 90°; use STAR/back-of-90 reference for second bend, not the arrow deduct.\n5. Bend in one plane, verify leg separation."
            }else if(type=="Kicked 90°"){
                require(rise>0){"Kick rise required."}
                steps+="\nKICK MARK: ? VERIFY HOOK FACING and shoe reference; no physical kick mark calculated.\nKick diagonal travel: "+f(rise*mult)+"\nProjected run: "+f(rise/tan(radians))+"\n4. Choose actual kick location along straight leg and mark according to your shoe.\n5. Make "+angle+"° kick in required plane; check rise. Location is NOT a universal second mark."
            }
            steps
        }
        "Three-point saddle"->{
            require(rise>0&&centre>0){"Height and centre required."}
            val side=angle/2
            val geometric=1/sin(Math.toRadians(side))
            val traditional=saddleMethod.startsWith("Traditional")
            val calibrated=traditional&&(angle==30.0||angle==45.0)
            val multiplier=if(traditional&&angle==45.0)2.5 else if(traditional&&angle==30.0)3.8 else geometric
            val spacing=rise*multiplier;val shift=rise*tan(Math.toRadians(side/2))
            val b=centre+shift;val a=b-spacing;val c=b+spacing
            require(a>=0){"Not enough lead for first mark."}
            checkMarks(a,b,c)
            "Center "+angle+"°, side "+side+"°\nMarking method: "+saddleMethod+
            "\nSpacing multiplier: "+String.format(Locale.CANADA,"%.3f",multiplier)+" (geometric bend-centre = "+String.format(Locale.CANADA,"%.3f",geometric)+")"+
            "\nSide spacing: "+f(spacing)+"\nCenter shift: "+f(shift)+
            "\nA / B / C: "+f(a)+" / "+f(b)+" / "+f(c)+
            "\n\n1. Mark centre B at obstruction centre plus shift.\n2. Mark outside A and C equal spacing from B.\n3. Make centre bend "+angle+"° and two opposite outer bends "+side+"° in the same plane.\n4. Confirm shoe reference, gain and test-fit over the obstruction.\n"+
            (if(calibrated)"Traditional 2.5/3.8 field factors use centre NOTCH and outer ARROW; do not interchange with geometric centre positions." else "WARNING: THESE ARE GEOMETRIC BEND-CENTRE PLANNING POSITIONS, NOT VERIFIED ARROW/NOTCH SHOE MARKS.")
        }
        "Four-point saddle"->{
            require(rise>0&&width>0&&dist>0){"Height, width and reference required."}
            val spacing=rise*mult;val shrink=rise*tan(radians/2)
            val b=dist+shrink;val a=b-spacing;val c=b+width;val d=c+spacing
            require(a>=0){"Not enough lead from reference."}
            checkMarks(a,b,c,d)
            "Side spacing: "+f(spacing)+"\nShrink per offset: "+f(shrink)+
            "\nA/B/C/D: "+f(a)+" / "+f(b)+" / "+f(c)+" / "+f(d)+
            "\n\n1. Mark A,B,C,D from SAME end.\n2. Bend A and B opposite directions to rise over the obstruction.\n3. Bend C and D as a reverse offset back to original plane.\n4. Check all bends are level, parallel and clear of the obstacle."
        }
        else->"Choose a bend type."
    }
    val shoeCheck=if(type in listOf("Offset","Rolling offset","Three-point saddle","Four-point saddle"))
        if(minShoeGap==null)"Shoe spacing NOT VERIFIED: enter your bender minimum to check close marks."
        else "Mark gaps checked against your entered minimum of "+f(minShoeGap)+"."
        else "Additional shoe clearance and remaining developed material length NOT VERIFIED for this layout."
    return "10 FT EMT STOCK CHECK · 120 in / 3,048 mm maximum. Plotted same-datum marks are within stock.\n"+output+
        "\n\n"+shoeCheck+" Physical shoe radius, gain, head access and remaining straight legs still need confirmation."
}

private fun mobileBendMeasure(value:Double, units:String, precision:String):String {
    if(precision=="Exact")return String.format(Locale.CANADA,"%.3f %s",value,units)
    if(units=="mm") {
        val increment=if(precision=="5 mm")5.0 else 1.0
        return String.format(Locale.CANADA,"%.0f mm",round(value/increment)*increment)
    }
    val d=when(precision){"1/4 in"->4;"1/8 in"->8;else->16}
    val ticks=round(abs(value)*d).toLong()
    val whole=ticks/d
    val part=(ticks%d).toInt()
    if(part==0)return (if(value<0)"−" else "")+whole+" in"
    fun gcd(a:Int,b:Int):Int{var x=a;var y=b;while(y!=0){val t=x%y;x=y;y=t};return x}
    val divisor=gcd(part,d)
    return (if(value<0)"−" else "")+(if(whole==0L)"" else whole.toString()+" ")+(part/divisor)+"/"+(d/divisor)+" in"
}
