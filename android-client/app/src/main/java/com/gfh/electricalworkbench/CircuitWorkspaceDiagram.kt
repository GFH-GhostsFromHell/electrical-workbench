package com.gfh.electricalworkbench

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal enum class CircuitDiagramPart { SOURCE, RUN, LOAD }

/** One-line conceptual sketch, not a connection diagram or a conductor-count indication. */
@Composable
internal fun CircuitWorkspaceDiagram(
    voltage: String, phases: String, device: String, run: String, load: String,
    onEdit: (CircuitDiagramPart) -> Unit
) {
    Surface(shape=RoundedCornerShape(14.dp), color=EWColors.card,
        border=BorderStroke(1.dp,EWColors.outline),modifier=Modifier.fillMaxWidth()) {
        Column(Modifier.padding(vertical=7.dp),verticalArrangement=Arrangement.spacedBy(3.dp)) {
            Text("Circuit sketch · tap to edit",color=EWColors.muted,
                style=MaterialTheme.typography.labelMedium,modifier=Modifier.padding(horizontal=12.dp))
            Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.Top) {
                DiagramPart(CircuitDiagramPart.SOURCE,"Panel / OCPD",
                    "${voltage} V · ${phases}φ\n${device} A",Modifier.weight(1f),onEdit)
                DiagramPart(CircuitDiagramPart.RUN,"Cable run","${run} m\none way",Modifier.weight(1f),onEdit)
                DiagramPart(CircuitDiagramPart.LOAD,"Load","${load} A",Modifier.weight(1f),onEdit)
            }
        }
    }
}
@Composable
private fun DiagramPart(part:CircuitDiagramPart,title:String,value:String,modifier:Modifier,
    onEdit:(CircuitDiagramPart)->Unit) {
    val accent=EWColors.primary
    val ink=EWColors.text
    Column(modifier.clickable(role=Role.Button,onClick={onEdit(part)})
        .semantics {contentDescription="Edit $title, $value"}
        .padding(bottom=4.dp),horizontalAlignment=Alignment.CenterHorizontally) {
        Canvas(Modifier.fillMaxWidth().height(44.dp)) {
            val x=size.width; val y=size.height; val cy=y*.56f
            val stroke=2.dp.toPx()
            when(part) {
                CircuitDiagramPart.SOURCE -> {
                    val left=x*.28f; val w=x*.44f; val top=y*.13f; val h=y*.76f
                    drawRoundRect(ink,Offset(left,top),Size(w,h),CornerRadius(4.dp.toPx()),style=Stroke(stroke))
                    drawLine(accent,Offset(left+w*.22f,cy),Offset(left+w*.42f,cy),stroke)
                    drawLine(accent,Offset(left+w*.42f,cy),Offset(left+w*.67f,cy-y*.17f),stroke)
                    drawLine(accent,Offset(left+w*.69f,cy),Offset(x,cy),stroke)
                }
                CircuitDiagramPart.RUN -> {
                    drawLine(accent,Offset(0f,cy),Offset(x,cy),stroke*1.6f)
                    drawLine(ink,Offset(x*.16f,y*.88f),Offset(x*.84f,y*.88f),stroke*.65f)
                    for(tick in listOf(.16f,.84f)) drawLine(ink,Offset(x*tick,y*.76f),Offset(x*tick,y*.98f),stroke*.65f)
                }
                CircuitDiagramPart.LOAD -> {
                    val radius=minOf(x*.23f,y*.34f)
                    drawLine(accent,Offset(0f,cy),Offset(x*.5f-radius,cy),stroke)
                    drawCircle(ink,radius,Offset(x*.5f,cy),style=Stroke(stroke))
                    drawLine(accent,Offset(x*.5f-radius*.48f,cy),Offset(x*.5f+radius*.48f,cy),stroke)
                }
            }
        }
        Text(title,color=EWColors.text,fontWeight=FontWeight.SemiBold,fontSize=12.sp,
            textAlign=TextAlign.Center,modifier=Modifier.fillMaxWidth().padding(horizontal=3.dp))
        Text(value,color=accent,fontSize=12.sp,lineHeight=15.sp,
            textAlign=TextAlign.Center,modifier=Modifier.fillMaxWidth().padding(horizontal=3.dp))
    }
}

/** Snapshot summary uses the exact same reviewed arithmetic as the full worked report. */
@Composable
internal fun CircuitReviewSummary(input:CircuitReviewMath.Input,result:CircuitReviewMath.Result) {
    fun n(v:Double)=String.format(java.util.Locale.CANADA,"%.2f",v)
    Column(verticalArrangement=Arrangement.spacedBy(7.dp),modifier=Modifier.fillMaxWidth()) {
        ReviewMetric("Conductor ampacity","${n(result.adjustedAmpacityA)} A / ${n(result.designCurrentA)} A required",
            result.ampacityArithmeticFits)
        ReviewMetric("Estimated voltage drop","${n(result.voltageDropPercent)}% / ${n(input.maxVoltageDropPercent)}% entered limit",
            result.voltageDropArithmeticFits)
        ReviewMetric("Device screen","${n(input.selectedOcpdA)} A selected",result.protectionScreenFits)
        Text("Maximum estimated one-way run: ${n(result.maximumOneWayLengthM)} m",
            fontWeight=FontWeight.SemiBold,color=EWColors.text,style=MaterialTheme.typography.bodyMedium)
        Text("Arithmetic only · not a Code or installation approval.",color=EWColors.warning,
            style=MaterialTheme.typography.labelMedium)
    }
}
@Composable
private fun ReviewMetric(title:String,value:String,fits:Boolean) {
    Surface(shape=RoundedCornerShape(10.dp),color=EWColors.raised,
        border=BorderStroke(1.dp,if(fits) EWColors.good else EWColors.danger),modifier=Modifier.fillMaxWidth()) {
        Row(Modifier.padding(9.dp),verticalAlignment=Alignment.CenterVertically,
            horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f)) {
                Text(title,fontWeight=FontWeight.SemiBold,fontSize=13.sp,color=EWColors.text)
                Text(value,fontSize=12.sp,color=EWColors.muted)
            }
            Text(if(fits) "Within\ninputs" else "Review",color=if(fits) EWColors.good else EWColors.danger,
                textAlign=TextAlign.End,fontWeight=FontWeight.SemiBold,fontSize=12.sp)
        }
    }
}
