package io.bentropie.irl;
import android.app.Activity;import android.os.Bundle;import android.content.*;import android.provider.Settings;import android.widget.*;import android.text.InputType;
public class Setup extends Activity {
 public void onCreate(Bundle b){super.onCreate(b);var p=getSharedPreferences("bridge",0);var l=new LinearLayout(this);l.setOrientation(1);l.setPadding(24,32,24,24);
 TextView hint=new TextView(this);hint.setText("Nur Titel und Interpret der ausgewählten Musik-App senden. Keine Audiodaten oder Benachrichtigungstexte. HTTPS erforderlich.");l.addView(hint);
 EditText url=new EditText(this);url.setHint("https://server.example");url.setText(p.getString("url",""));l.addView(url);
 EditText key=new EditText(this);key.setHint("Medien-Token aus Admin");key.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);key.setText(p.getString("key",""));l.addView(key);
 EditText pkg=new EditText(this);pkg.setHint("Paketname, z.B. com.google.android.apps.youtube.music");pkg.setText(p.getString("pkg","com.google.android.apps.youtube.music"));l.addView(pkg);
 Switch enabled=new Switch(this);enabled.setText("Musiktitel senden");enabled.setChecked(p.getBoolean("enabled",false));l.addView(enabled);
 Button save=new Button(this);save.setText("Speichern");l.addView(save);save.setOnClickListener(v->{String u=url.getText().toString().trim();try{java.net.URI x=new java.net.URI(u);if(!"https".equals(x.getScheme())||x.getHost()==null||x.getUserInfo()!=null||x.getQuery()!=null||x.getFragment()!=null)throw new Exception();p.edit().putString("url",u.replaceAll("/+$","")).putString("key",key.getText().toString().trim()).putString("pkg",pkg.getText().toString().trim()).putBoolean("enabled",enabled.isChecked()).apply();Toast.makeText(this,"Gespeichert",0).show();}catch(Exception e){Toast.makeText(this,"Gültige HTTPS-Adresse nötig",1).show();}});
 Button access=new Button(this);access.setText("Medienzugriff erlauben");l.addView(access);access.setOnClickListener(v->startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));setContentView(l);}
}
