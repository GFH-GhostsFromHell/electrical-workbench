package com.gfh.electricalworkbench

/** Display only known states. A missing/unknown state must never imply completed erasure. */
internal fun playDeletionStatusMessage(requested: Boolean, stage: String): String =
    if (!requested) "No pending deletion request was found. Contact support if you previously requested deletion."
    else when (stage) {
        "REVIEWING" -> "Your deletion request is being reviewed. Data has not yet been deleted."
        "WAITING_FOR_CUSTOMER" -> "Support needs additional verification. Check your registered email or contact support."
        "BILLING_OR_PROVIDER_REVIEW" -> "Billing or linked services require review. This does not cancel recurring payments."
        "SHARED_RECORD_REVIEW" -> "Shared or enterprise records require ownership and retention review."
        else -> "Deletion request recorded. Processing is pending."
    }
