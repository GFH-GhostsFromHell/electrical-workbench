package ca.callevidence.logger;

import org.json.*;
import java.time.Instant;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

final class Report {
    static JSONObject selected(JSONArray rows) throws Exception {
        JSONArray chosen=new JSONArray();for(int i=0;i<rows.length();i++){JSONObject r=rows.getJSONObject(i);if(EvidenceStore.annotation(r).optBoolean("include",false))chosen.put(r);}
        JSONObject body=new JSONObject();body.put("format","Call Evidence Logger / 1");body.put("exportedAtUtc",Instant.now().toString());body.put("limitations","Displayed caller ID is not identity. Carrier verification authenticates number information, not the human caller. Automatic records describe incoming screening events, not answered status or duration. Manual entries and notes are user-provided. This export is not carrier-certified or independently timestamped.");body.put("recordCount",chosen.length());body.put("records",chosen);
        String canonical=body.toString();byte[] digest=MessageDigest.getInstance("SHA-256").digest(canonical.getBytes(StandardCharsets.UTF_8));StringBuilder hex=new StringBuilder();for(byte b:digest)hex.append(String.format(Locale.ROOT,"%02x",b&255));
        JSONObject envelope=new JSONObject();envelope.put("report",body);envelope.put("sha256OfCompactReportJson",hex.toString());return envelope;
    }
    static String text(JSONObject envelope) throws JSONException {
        JSONObject b=envelope.getJSONObject("report");JSONArray rows=b.getJSONArray("records");StringBuilder s=new StringBuilder("CALL INCIDENT REPORT\nExported (UTC): ").append(b.getString("exportedAtUtc")).append("\nSelected entries: ").append(rows.length()).append("\n\n").append(b.getString("limitations")).append("\n\n");
        for(int i=0;i<rows.length();i++){JSONObject r=rows.getJSONObject(i);s.append(i+1).append(". Record ID: ").append(r.getString("id")).append("\nSource: ").append(r.getString("source")).append("\nEvent (UTC): ").append(r.getString("eventTimeUtc")).append("\nCaptured (UTC): ").append(r.getString("captureTimeUtc")).append("\nDevice time zone: ").append(r.getString("deviceZoneAtCapture")).append("\nDisplayed number: ").append(r.optString("displayedNumber")).append("\nDisplayed name: ").append(r.optString("displayedName")).append("\nCarrier verification: ").append(r.optString("carrierVerification")).append("\n");JSONArray a=r.optJSONArray("annotations");if(a!=null)for(int j=0;j<a.length();j++){JSONObject n=a.getJSONObject(j);s.append("User annotation (UTC): ").append(n.optString("editedAtUtc")).append("\nExact words: ").append(n.optString("exactWords")).append("\nContext: ").append(n.optString("context")).append("\nOutcome: ").append(n.optString("outcome")).append("\n");}s.append("\n");}return s.toString();
    }
}
