package io.bentropie.irl;
import android.service.notification.NotificationListenerService;import android.media.session.*;import android.media.MediaMetadata;import android.content.*;import java.net.*;import java.nio.charset.StandardCharsets;import java.util.concurrent.*;import org.json.JSONObject;
public class Bridge extends NotificationListenerService {
 private ScheduledExecutorService worker;private String last="";
 @Override public void onListenerConnected(){super.onListenerConnected();if(worker!=null)worker.shutdownNow();worker=Executors.newSingleThreadScheduledExecutor();worker.scheduleWithFixedDelay(this::tick,0,3,TimeUnit.SECONDS);}
 @Override public void onListenerDisconnected(){if(worker!=null)worker.shutdownNow();worker=null;super.onListenerDisconnected();}
 @Override public void onDestroy(){if(worker!=null)worker.shutdownNow();super.onDestroy();}
 private void tick(){try{
 var p=getSharedPreferences("bridge",0);if(!p.getBoolean("enabled",false)){last="";return;}String pkg=p.getString("pkg",""),url=p.getString("url",""),key=p.getString("key","");if(pkg.isEmpty()||!url.startsWith("https://")||key.isEmpty())return;
 var manager=(MediaSessionManager)getSystemService(MEDIA_SESSION_SERVICE);String title="",artist="";
 for(MediaController c:manager.getActiveSessions(new ComponentName(this,Bridge.class))){if(!pkg.equals(c.getPackageName()))continue;var state=c.getPlaybackState();var meta=c.getMetadata();if(state==null||meta==null||state.getState()!=PlaybackState.STATE_PLAYING)continue;title=clean(meta.getString(MediaMetadata.METADATA_KEY_TITLE));artist=clean(meta.getString(MediaMetadata.METADATA_KEY_ARTIST));break;}
 String fingerprint=url+"|"+pkg+"|"+title+"|"+artist;if(fingerprint.equals(last))return;
 byte[] body=new JSONObject().put("title",title).put("artist",artist).toString().getBytes(StandardCharsets.UTF_8);
 var conn=(HttpURLConnection)new URL(url+"/api/state").openConnection();try{conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(5000);conn.setReadTimeout(5000);conn.setRequestMethod("POST");conn.setDoOutput(true);conn.setRequestProperty("Authorization","Bearer "+key);conn.setRequestProperty("Content-Type","application/json");try(var out=conn.getOutputStream()){out.write(body);}if(conn.getResponseCode()==200)last=fingerprint;}finally{conn.disconnect();}
 }catch(Exception ignored){}}
 private static String clean(String s){return s==null?"":s.substring(0,Math.min(s.length(),240));}
}
