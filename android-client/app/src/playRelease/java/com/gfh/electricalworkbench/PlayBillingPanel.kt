package com.gfh.electricalworkbench

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.sp
import com.android.billingclient.api.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Base64
import java.util.UUID

private val billingProducts = listOf("ewb_tier2_monthly","ewb_tier3_monthly")
private data class Plan(val product: ProductDetails, val offer: ProductDetails.SubscriptionOfferDetails)

private fun Context.findActivity(): Activity? = when(this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

private fun playApi(session: MobileSession, path: String, body: JSONObject? = null): JSONObject {
    check(BuildConfig.PLAY_BILLING_SANDBOX)
    check(path in setOf("options","reserve","verify"))
    val connection = URL(BuildConfig.PORTAL_ORIGIN + "/api/client/play-billing/" + path).openConnection() as HttpURLConnection
    connection.instanceFollowRedirects = false
    connection.connectTimeout = 15_000
    connection.readTimeout = 30_000
    connection.setRequestProperty("Authorization","Basic " + Base64.getEncoder().encodeToString((session.username+":"+session.password).toByteArray(Charsets.UTF_8)))
    connection.setRequestProperty("Accept","application/json")
    connection.setRequestProperty("X-Workbench-Play","1")
    try {
        if(body!=null){
            connection.requestMethod="POST"
            connection.doOutput=true
            connection.setRequestProperty("Content-Type","application/json")
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        }
        check(connection.responseCode == 200) { "Billing service unavailable" }
        val result=connection.inputStream.bufferedReader().use { it.readText() }
        check(result.length <= 65_536)
        val json=JSONObject(result)
        check(json.optBoolean("testOnly")) { "Unexpected billing environment" }
        return json
    } finally { connection.disconnect() }
}

/** Only an explicitly assembled sandbox build may launch Play Billing. */
@Composable
internal fun PlayBillingPanel(session: MobileSession) {
    if(!BuildConfig.PLAY_BILLING_SANDBOX) return
    val context=LocalContext.current
    val activity=context.findActivity() ?: return
    val scope=rememberCoroutineScope()
    var status by remember(session.username){mutableStateOf("Checking sandbox billing…")}
    var enabled by remember(session.username){mutableStateOf(false)}
    var ready by remember(session.username){mutableStateOf(false)}
    var busy by remember(session.username){mutableStateOf(false)}
    var plans by remember(session.username){mutableStateOf<List<Plan>>(emptyList())}
    var currentTier by remember(session.username){mutableStateOf(session.tier)}
    var client by remember(session.username){mutableStateOf<BillingClient?>(null)}
    var confirmation by remember(session.username){mutableStateOf<Plan?>(null)}

    fun reconcile(purchases: List<Purchase>) {
        scope.launch {
            busy=true
            try {
                val purchased=purchases.filter{it.products.any(billingProducts::contains)}
                if(purchased.isEmpty())status="No matching Google Play subscriptions on this device."
                var verified=0
                var pending=0
                var failed=0
                for(purchase in purchased) {
                    if(purchase.purchaseState!=Purchase.PurchaseState.PURCHASED){pending++;continue}
                    val result=withContext(Dispatchers.IO){
                        runCatching { playApi(session,"verify",JSONObject().put("token",purchase.purchaseToken)) }
                    }
                    result.onSuccess {
                        currentTier=it.optString("currentTier",currentTier)
                        if(it.optString("outcome")=="ACKNOWLEDGED")verified++ else pending++
                    }.onFailure { failed++ }
                }
                if(purchased.isNotEmpty())status="Restoration: $verified verified, $pending pending, $failed could not be verified. Access is determined by the server."
            } finally { busy=false }
        }
    }
    fun restore(billing:BillingClient){
        billing.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()){result,purchases->
            if(result.responseCode==BillingClient.BillingResponseCode.OK)reconcile(purchases)
            else scope.launch{status="Unable to query subscriptions from Google Play."}
        }
    }

    LaunchedEffect(session.username) {
        val result=withContext(Dispatchers.IO){runCatching{playApi(session,"options")}}
        enabled=result.getOrNull()?.optBoolean("enabled")==true
        currentTier=result.getOrNull()?.optString("currentTier",session.tier)?:session.tier
        status=if(enabled)"Connect to Google Play to test subscriptions." else "Sandbox billing is not enabled on the server."
    }

    DisposableEffect(enabled,session.username) {
        if(!enabled) { onDispose { } }
        else {
            val billing=BillingClient.newBuilder(context)
                .setListener { result,purchases ->
                    scope.launch{
                        busy=false
                        when(result.responseCode){
                            BillingClient.BillingResponseCode.OK -> reconcile(purchases.orEmpty())
                            BillingClient.BillingResponseCode.USER_CANCELED -> status="Purchase cancelled. A previous reservation may require reconciliation."
                            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> client?.let{restore(it)}
                            else -> status="Google Play could not complete the purchase."
                        }
                    }
                }
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection().build()
            client=billing
            billing.startConnection(object:BillingClientStateListener{
                override fun onBillingSetupFinished(result:BillingResult){
                    scope.launch{
                        ready=result.responseCode==BillingClient.BillingResponseCode.OK
                        if(!ready){status="Google Play billing unavailable on this device.";return@launch}
                        val products=billingProducts.map{ id->QueryProductDetailsParams.Product.newBuilder()
                            .setProductId(id).setProductType(BillingClient.ProductType.SUBS).build()}
                        billing.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(products).build()){response,details->
                            scope.launch{
                                if(response.responseCode==BillingClient.BillingResponseCode.OK){
                                    plans=details.productDetailsList.mapNotNull{ product->
                                        product.subscriptionOfferDetails?.firstOrNull { offer ->
                                            offer.basePlanId=="monthly" && offer.offerId==null &&
                                                offer.pricingPhases.pricingPhaseList.size==1 &&
                                                offer.pricingPhases.pricingPhaseList.first().billingPeriod=="P1M"
                                        }?.let { Plan(product,it) }
                                    }
                                    status=if(plans.isEmpty())"No configured monthly test plans found." else "Google Play monthly test plans loaded."
                                }else status="Google Play plan details unavailable."
                            }
                        }
                        restore(billing)
                    }
                }
                override fun onBillingServiceDisconnected(){scope.launch{ready=false;status="Google Play disconnected. Reopen profile to reconnect."}}
            })
            onDispose { billing.endConnection();client=null }
        }
    }

    MWCard("Google Play subscriptions · test environment") {
        Text("License testing only. Do not use real customer accounts or non-test payment methods.",color=MWAmber,fontSize=12.sp)
        Text("Verified account tier: $currentTier",color=MWText)
        Text(status,color=MWMuted,fontSize=13.sp)
        for(plan in plans){
            val price=plan.offer.pricingPhases.pricingPhaseList.first().formattedPrice
            val tier=if(plan.product.productId=="ewb_tier2_monthly")"Tier 2" else "Tier 3"
            Button(enabled=ready&&!busy&&currentTier=="TIER_1",onClick={confirmation=plan},modifier=Modifier.fillMaxWidth()){
                Text("$tier · $price / month")
            }
        }
        OutlinedButton(enabled=ready&&!busy,onClick={client?.let{restore(it)}},modifier=Modifier.fillMaxWidth()){
            Text("Restore Google Play subscriptions")
        }
        OutlinedButton(onClick={openExternal(context,"https://play.google.com/store/account/subscriptions")},modifier=Modifier.fillMaxWidth()){
            Text("Manage Google Play subscriptions")
        }
    }
    confirmation?.let{plan->
        androidx.compose.material3.AlertDialog(onDismissRequest={confirmation=null},
            title={Text("Start Google Play test subscription?")},
            text={Text("Confirm you are using an authorized license-test account and a test payment instrument. The Google Play confirmation screen provides the actual terms.")},
            confirmButton={Button(onClick={
                confirmation=null
                scope.launch{
                    busy=true
                    try{
                        val prefs=context.getSharedPreferences("ewb.play.test.attempts",Context.MODE_PRIVATE)
                        val key="attempt:"+session.username
                        val attempt=prefs.getString(key,null)?:UUID.randomUUID().toString().also{prefs.edit().putString(key,it).apply()}
                        val reservation=withContext(Dispatchers.IO){
                            runCatching{playApi(session,"reserve",JSONObject().put("attemptId",attempt))}
                        }.getOrNull()
                        val id=reservation?.optString("accountId").orEmpty()
                        if(!id.matches(Regex("[a-f0-9]{64}"))){status="Cannot reserve this purchase. Contact support if another billing attempt exists.";return@launch}
                        val billing=client
                        if(billing==null||!billing.isReady){status="Google Play not connected.";return@launch}
                        val params=BillingFlowParams.newBuilder().setObfuscatedAccountId(id)
                            .setProductDetailsParamsList(listOf(BillingFlowParams.ProductDetailsParams.newBuilder()
                                .setProductDetails(plan.product).setOfferToken(plan.offer.offerToken).build())).build()
                        val response=billing.launchBillingFlow(activity,params)
                        status=if(response.responseCode==BillingClient.BillingResponseCode.OK)"Google Play confirmation opened." else "Google Play could not open the purchase."
                    }finally{busy=false}
                }
            }){Text("Continue to Google Play")}},
            dismissButton={OutlinedButton(onClick={confirmation=null}){Text("Cancel")}})
    }
}
