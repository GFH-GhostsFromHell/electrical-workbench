package com.gfh.electricalworkbench

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class AccountEntryActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        EWColors.load(this)
        if (RememberedMobileSession.exists(this)) {
            startActivity(Intent(this, MobileWorkbenchActivity::class.java))
            finish()
            return
        }
        setContent { AccountEntryScreen() }
    }

    @Composable
    private fun AccountEntryScreen() {
        WorkbenchSignInTheme {
            val colors = MaterialTheme.colorScheme
            val scroll = rememberScrollState()
            androidx.compose.foundation.layout.Box(
                Modifier.fillMaxSize().background(colors.background)
                    .statusBarsPadding().navigationBarsPadding().padding(20.dp)
            ) {
                Column(
                    Modifier.align(androidx.compose.ui.Alignment.Center)
                        .widthIn(max = 400.dp).fillMaxWidth()
                        .verticalScroll(scroll, enabled = scroll.maxValue > 0),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    WorkbenchBrandHeader()
                    Card(
                        colors = CardDefaults.cardColors(containerColor = colors.surface),
                        border = BorderStroke(1.dp, colors.outline.copy(alpha = .55f)),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Account access", color = colors.onSurface, fontSize = 24.sp,
                                lineHeight = 29.sp, fontWeight = FontWeight.Bold)
                            Button(
                                onClick = { startActivity(Intent(this@AccountEntryActivity, MobileWorkbenchActivity::class.java)); finish() },
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                            ) { Text("Sign in", fontWeight = FontWeight.SemiBold) }
                            for ((label, tab) in listOf("Create account" to "signup", "Verify email code" to "verify",
                                "Forgot username" to "forgot-username", "Reset password" to "forgot-password")) {
                                OutlinedButton(
                                    onClick = { openAccount(tab) },
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(1.dp, colors.outline),
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                                ) { Text(label) }
                            }
                            Text(if (BuildConfig.PLAY_DISTRIBUTION) "Create a free account or sign in to access your existing account." else "Tier selection is available during registration. Paid tiers only activate after confirmed checkout.",
                                color = colors.onSurfaceVariant, fontSize = 12.sp, lineHeight = 16.sp)
                        }
                    }
                }
            }
        }
    }

    private fun openAccount(tab: String) {
        startActivity(Intent(this, AccountAccessActivity::class.java).putExtra("tab", tab))
    }
}
