package ca.callevidence.logger;

import android.os.Build;
import android.telecom.Call;
import android.telecom.CallScreeningService;
import android.telecom.Connection;
import android.net.Uri;
import java.time.*;

public final class EvidenceScreeningService extends CallScreeningService {
    @Override public void onScreenCall(Call.Details details) {
        if(details.getCallDirection()!=Call.Details.DIRECTION_INCOMING)return;
        // Always allow normal calls; never delay ringing to save a log.
        respondToCall(details,new CallResponse.Builder().setDisallowCall(false).setRejectCall(false).setSilenceCall(false).setSkipCallLog(false).setSkipNotification(false).build());
        if(!getSharedPreferences("settings",MODE_PRIVATE).getBoolean("enabled",false))return;
        try {
            Uri u=details.getHandle(); if(u==null||!"tel".equals(u.getScheme()))return;
            String number=u.getSchemeSpecificPart(); if(number==null)number="";
            String name=details.getCallerDisplayName(); if(name==null)name="";
            String status="Unavailable";
            if(Build.VERSION.SDK_INT>=30){int v=details.getCallerNumberVerificationStatus();if(v==Connection.VERIFICATION_STATUS_PASSED)status="Passed";else if(v==Connection.VERIFICATION_STATUS_FAILED)status="Failed";else status="Not verified";}
            long created=details.getCreationTimeMillis();String source=created>0?"Android incoming call screening event":"Android incoming call callback time (creation time unavailable)";
            new EvidenceStore(this).add(EvidenceStore.entry(source,number,name,created>0?Instant.ofEpochMilli(created).toString():Instant.now().toString(),ZoneId.systemDefault().getId(),status));
        } catch(Exception e) { getSharedPreferences("settings",MODE_PRIVATE).edit().putString("captureError","An incoming event could not be saved. Check storage and add the call manually.").apply(); }
    }
}
