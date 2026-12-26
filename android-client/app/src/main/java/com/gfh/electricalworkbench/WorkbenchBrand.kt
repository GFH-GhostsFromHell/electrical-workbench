package com.gfh.electricalworkbench

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Brand artwork is decorative beside the live, accessible app name. */
@Composable
internal fun WorkbenchBrandMark(modifier: Modifier = Modifier) {
    Image(painter = painterResource(R.drawable.ewb_brand_icon), contentDescription = null, modifier = modifier)
}

@Composable
internal fun WorkbenchBrandHeader() {
    Row(
        modifier = Modifier.fillMaxWidth()
            .background(Color(0xFF06254B), RoundedCornerShape(12.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        WorkbenchBrandMark(Modifier.size(52.dp))
        Column(Modifier.weight(1f)) {
            Text("ELECTRICAL", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
            Text("WORKBENCH", color = Color(0xFFFFAA00), fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
            Text("Built for the Canadian Electrical Code", color = Color.White, fontSize = 11.sp, lineHeight = 14.sp)
        }
    }
}
