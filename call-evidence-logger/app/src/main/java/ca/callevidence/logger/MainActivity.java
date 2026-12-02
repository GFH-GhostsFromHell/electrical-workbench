package ca.callevidence.logger;

import android.app.*;
import android.app.role.RoleManager;
import android.content.*;
import android.os.Bundle;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.time.*;
import java.nio.charset.StandardCharsets;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity {
    private static final int ROLE=10, EXPORT=11;
    private EvidenceStore store;private LinearLayout root;private byte[] pending;
    @Override public void onCreate(Bundle state){super.onCreate(state);store=new EvidenceStore(this);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);if(state!=null)pending=state.getByteArray("pending");}
    @Override protected void onSaveInstanceState(Bundle state){super.onSaveInstanceState(state);/* Never put sensitive export contents into saved-state bundles. */}
    @Override protected void onResume(){super.onResume();render();}
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView label(String s,int size){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setPadding(0,dp(6),0,dp(6));t.setTextColor(0xff172B3D);return t;}
    private void add(String s,int size){root.addView(label(s,size));}
    private void button(String text,Runnable action){Button b=new Button(this);b.setAllCaps(false);b.setText(text);b.setOnClickListener(v->action.run());root.addView(b);}
    private boolean role(){RoleManager r=getSystemService(RoleManager.class);return r!=null&&r.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)&&r.isRoleHeld(RoleManager.ROLE_CALL_SCREENING);}
    private void enable(){RoleManager r=getSystemService(RoleManager.class);if(r==null||!r.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)){toast("Call screening is unavailable on this device.");return;}if(role()){getSharedPreferences("settings",0).edit().putBoolean("enabled",true).apply();render();return;}new AlertDialog.Builder(this).setTitle("Enable call evidence capture?").setMessage("Android allows only one caller ID/spam app at a time. Selecting this app may replace existing spam protection. This app allows all calls. Contact calls, private numbers and app calls may not be delivered. No Internet access or audio recording.").setNegativeButton("Cancel",null).setPositiveButton("Choose app",(d,w)->startActivityForResult(r.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING),ROLE)).show();}
    private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
    private void error(Exception e){new AlertDialog.Builder(this).setTitle("Operation unsuccessful").setMessage("Could not complete the action. Existing encrypted records have not intentionally been replaced. Check storage or try again.").setPositiveButton("OK",null).show();}
    private void render(){
        ScrollView scroll=new ScrollView(this);root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(dp(18),dp(28),dp(18),dp(32));root.setBackgroundColor(0xfff4f7fa);scroll.addView(root);setContentView(scroll);
        if(android.os.Build.VERSION.SDK_INT>=30)root.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars());v.setPadding(dp(18)+i.left,dp(18)+i.top,dp(18)+i.right,dp(20)+i.bottom);return insets;});
        add("Call Evidence Logger",27);add("Private incident records • No network access",14);
        boolean enabled=role()&&getSharedPreferences("settings",0).getBoolean("enabled",false);add(enabled?"Automatic capture enabled (eligible incoming calls only)":"Automatic capture off",16);
        button(enabled?"Pause automatic capture":"Enable automatic capture",()->{if(enabled){getSharedPreferences("settings",0).edit().putBoolean("enabled",false).apply();render();}else enable();});
        if(role())add("This app currently holds the caller ID/spam role. To restore your previous spam protection, change the default caller ID app in Android Settings.",13);
        String captureError=getSharedPreferences("settings",0).getString("captureError","");if(!captureError.isEmpty()){add(captureError,14);button("Dismiss capture warning",()->{getSharedPreferences("settings",0).edit().remove("captureError").apply();render();});}
        add("For an immediate threat, call 911. For recurring harassment, contact your carrier and local police. Caller ID is not proof of who called.",14);
        button("Add a call manually",this::manual);button("Refresh records",this::render);button("Export selected incidents (text)",()->export(false));button("Export selected incidents (JSON)",()->export(true));
        try{JSONArray rows=store.list();int selected=0;for(int i=0;i<rows.length();i++)if(EvidenceStore.annotation(rows.getJSONObject(i)).optBoolean("include"))selected++;add(rows.length()+" entries · "+selected+" selected for report",18);
            if(rows.length()==0)add("No records yet. Enable capture or add an incident manually.",15);
            for(int i=rows.length()-1;i>=0;i--){JSONObject r=rows.getJSONObject(i);JSONObject note=EvidenceStore.annotation(r);String n=r.optString("displayedNumber");int repeats=0;if(!n.isBlank())for(int j=0;j<rows.length();j++)if(n.equals(rows.getJSONObject(j).optString("displayedNumber")))repeats++;
                LinearLayout card=new LinearLayout(this);card.setOrientation(LinearLayout.VERTICAL);card.setPadding(dp(12),dp(10),dp(12),dp(10));card.setBackgroundColor(0xffffffff);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(8);root.addView(card,p);
                card.addView(label(n.isBlank()?"Number unavailable":n,19));if(!r.optString("displayedName").isBlank())card.addView(label("Displayed name: "+r.optString("displayedName"),15));
                String date=r.optString("eventTimeUtc");try{date=Instant.parse(date).atZone(ZoneId.of(r.optString("deviceZoneAtCapture"))).toString();}catch(Exception ignored){}card.addView(label(date+"\n"+r.optString("source")+" · Carrier: "+r.optString("carrierVerification"),13));if(repeats>1)card.addView(label(repeats+" entries with this exact displayed number (not an identity match)",13));
                if(note.optBoolean("include"))card.addView(label("Selected for police report",14));if(!note.optString("exactWords").isEmpty())card.addView(label("Reported words: "+note.optString("exactWords"),14));
                Button edit=new Button(this);edit.setAllCaps(false);edit.setText("Review / add incident notes");edit.setOnClickListener(v->annotate(r));card.addView(edit);Button del=new Button(this);del.setAllCaps(false);del.setText("Delete entry");del.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Delete this record?").setMessage("Export any important evidence first. This removes the local entry, not copies already exported.").setNegativeButton("Cancel",null).setPositiveButton("Delete",(d,w)->{try{store.remove(r.optString("id"));render();}catch(Exception e){error(e);}}).show());card.addView(del);
            }
        }catch(Exception e){add("Encrypted log could not be read. Records will not be intentionally overwritten.",16);}
    }
    private EditText field(LinearLayout l,String name,String value,boolean multiline){l.addView(label(name,14));EditText t=new EditText(this);t.setText(value);t.setInputType(InputType.TYPE_CLASS_TEXT|(multiline?InputType.TYPE_TEXT_FLAG_MULTI_LINE:0));t.setSingleLine(!multiline);if(multiline)t.setMinLines(2);l.addView(t);return t;}
    private LinearLayout dialogFields(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(20),dp(8),dp(20),dp(12));return l;}
    private ScrollView wrapper(LinearLayout l){ScrollView s=new ScrollView(this);s.addView(l);return s;}
    private void manual(){LinearLayout l=dialogFields();EditText number=field(l,"Displayed number (or blank if private)","",false),name=field(l,"Displayed caller ID name (if any)","",false),date=field(l,"Date/time with offset (ISO 8601)",OffsetDateTime.now().withNano(0).toString(),false);AlertDialog dlg=new AlertDialog.Builder(this).setTitle("Manual call record").setView(wrapper(l)).setNegativeButton("Cancel",null).setPositiveButton("Save",null).create();dlg.setOnShowListener(x->dlg.getButton(-1).setOnClickListener(v->{try{String n=number.getText().toString().trim(),nm=name.getText().toString().trim();if(n.length()>100||nm.length()>200)throw new IllegalArgumentException();OffsetDateTime when=OffsetDateTime.parse(date.getText().toString().trim());JSONObject r=EvidenceStore.entry("Manual user entry",n,nm,when.toInstant().toString(),when.getOffset().getId(),"Not available for manual entry");store.add(r);dlg.dismiss();render();annotate(r);}catch(Exception e){date.setError("Check the date, number and storage availability.");}}));dlg.show();}
    private void annotate(JSONObject r){JSONObject n=EvidenceStore.annotation(r);LinearLayout l=dialogFields();EditText words=field(l,"Exact words heard (quote only what you remember)",n.optString("exactWords"),true),context=field(l,"Context / observations (separate interpretations)",n.optString("context"),true),outcome=field(l,"Outcome (missed, answered, voicemail, unknown, etc.)",n.optString("outcome"),false);CheckBox mark=new CheckBox(this);mark.setText("Include in next report");mark.setChecked(n.optBoolean("include"));l.addView(mark);AlertDialog dlg=new AlertDialog.Builder(this).setTitle("Incident notes").setView(wrapper(l)).setNegativeButton("Cancel",null).setPositiveButton("Save",null).create();dlg.setOnShowListener(x->dlg.getButton(-1).setOnClickListener(v->{try{String a=words.getText().toString(),b=context.getText().toString(),c=outcome.getText().toString();if(a.length()>4000||b.length()>4000||c.length()>200){toast("Notes exceed maximum length.");return;}store.annotate(r.optString("id"),a,b,c,mark.isChecked());dlg.dismiss();render();}catch(Exception e){error(e);}}));dlg.show();}
    private void export(boolean json){try{JSONObject report=Report.selected(store.list());if(report.getJSONObject("report").getInt("recordCount")==0){toast("Select incident records first.");return;}pending=(json?report.toString(2):Report.text(report)).getBytes(StandardCharsets.UTF_8);new AlertDialog.Builder(this).setTitle("Export selected records?").setMessage("The exported report is readable, not encrypted. It contains selected incident details and annotation history. Save it somewhere private and share only with your carrier, lawyer or police as appropriate.").setNegativeButton("Cancel",(d,w)->pending=null).setPositiveButton("Choose destination",(d,w)->{Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(json?"application/json":"text/plain");i.putExtra(Intent.EXTRA_TITLE,"call-evidence-"+LocalDate.now()+(json?".json":".txt"));startActivityForResult(i,EXPORT);}).show();}catch(Exception e){error(e);}}
    @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==ROLE&&result==RESULT_OK&&role()){getSharedPreferences("settings",0).edit().putBoolean("enabled",true).apply();render();}if(request==EXPORT){byte[] payload=pending;pending=null;if(result==RESULT_OK&&data!=null&&data.getData()!=null){if(payload==null){toast("Export interrupted. Select export again.");return;}try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){if(out==null)throw new IOException("No destination");out.write(payload);out.flush();toast("Report saved.");}catch(Exception e){error(e);}}}}
}
