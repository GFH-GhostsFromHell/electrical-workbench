package ca.callevidence.logger;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.time.Instant;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

final class EvidenceStore {
    private static final String KEY = "call-evidence-v1";
    private static final int MAX = 5000;
    private static final Object LOCK = new Object();
    private final Context context;
    private final AtomicFile file;
    EvidenceStore(Context c) { context=c.getApplicationContext(); file=new AtomicFile(new File(context.getNoBackupFilesDir(),"calls.aes")); }
    private SecretKey key(boolean create) throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
        if(ks.containsAlias(KEY)) return (SecretKey)ks.getKey(KEY,null);
        if(!create) throw new IOException("Encryption key unavailable. Existing records will not be overwritten.");
        KeyGenerator kg=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return kg.generateKey();
    }
    private JSONArray read() throws Exception {
        byte[] raw;
        try { raw=file.readFully(); } catch(FileNotFoundException e) { return new JSONArray(); }
        if(raw.length<30||raw[0]!=1) throw new IOException("Invalid encrypted log. No data overwritten.");
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Arrays.copyOfRange(raw,1,13)));
        return new JSONArray(new String(c.doFinal(raw,13,raw.length-13),StandardCharsets.UTF_8));
    }
    private void write(JSONArray rows) throws Exception {
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE,key(true));
        byte[] iv=c.getIV(); if(iv.length!=12)throw new IOException("Unexpected encryption IV");
        byte[] data=c.doFinal(rows.toString().getBytes(StandardCharsets.UTF_8)); FileOutputStream out=file.startWrite();
        try { out.write(1);out.write(iv);out.write(data);file.finishWrite(out); } catch(Exception e) { file.failWrite(out);throw e; }
    }
    JSONArray list() throws Exception { synchronized(LOCK){return read();} }
    void add(JSONObject row) throws Exception { synchronized(LOCK){JSONArray rows=read();if(rows.length()>=MAX)throw new IOException("Log full. Export and remove old entries.");rows.put(row);write(rows);} }
    void annotate(String id,String words,String contextNote,String outcome,boolean include) throws Exception {
        synchronized(LOCK){JSONArray rows=read(); for(int i=0;i<rows.length();i++){JSONObject r=rows.getJSONObject(i);if(id.equals(r.optString("id"))){JSONObject n=new JSONObject();n.put("editedAtUtc",Instant.now().toString());n.put("exactWords",words);n.put("context",contextNote);n.put("outcome",outcome);n.put("include",include);JSONArray history=r.optJSONArray("annotations");if(history==null){history=new JSONArray();r.put("annotations",history);}if(history.length()>=100)throw new IOException("Annotation limit reached; export the record.");history.put(n);write(rows);return;}}throw new IOException("Entry not found");}
    }
    void remove(String id) throws Exception { synchronized(LOCK){JSONArray rows=read(),next=new JSONArray();for(int i=0;i<rows.length();i++){JSONObject r=rows.getJSONObject(i);if(!id.equals(r.optString("id")))next.put(r);}write(next);} }
    static JSONObject annotation(JSONObject r) { JSONArray a=r.optJSONArray("annotations");return a==null||a.length()==0?new JSONObject():a.optJSONObject(a.length()-1); }
    static JSONObject entry(String source,String number,String name,String event,String zone,String verification) throws JSONException {
        JSONObject r=new JSONObject();r.put("id",UUID.randomUUID().toString());r.put("source",source);r.put("displayedNumber",number);r.put("displayedName",name);r.put("eventTimeUtc",event);r.put("captureTimeUtc",Instant.now().toString());r.put("deviceZoneAtCapture",zone);r.put("carrierVerification",verification);r.put("annotations",new JSONArray());return r;
    }
}
