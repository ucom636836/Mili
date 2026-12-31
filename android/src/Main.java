package org.bocapp.mili;

import android.app.Activity;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Bundle;
import android.webkit.*;
import android.view.WindowManager;
import android.widget.FrameLayout;
import java.io.*;

public class Main extends Activity {
    static final String BASE="https://mili.invalid/";
    WebView web;
    Bridge bridge=new Bridge();
    WifiManager.MulticastLock lock;

    public final class Bridge {
        volatile LanLink link=new LanLink();
        @JavascriptInterface public synchronized void stop(){
            link.stop();
            if(lock!=null&&lock.isHeld())lock.release();
        }
        @JavascriptInterface public synchronized void start(String id,String pin,String ip){
            stop();
            link=new LanLink();
            if(id.matches("g[0-9]{1,3}")){
                try{if(lock!=null)lock.acquire();}catch(Exception ignored){}
                link.startHost(id);
            }else link.join(pin,ip);
        }
        @JavascriptInterface public String status(){return link.status();}
        @JavascriptInterface public void push(String jpeg){if(jpeg.length()<300000)link.latest.set(jpeg);}
        @JavascriptInterface public String pull(){String f=link.latest.getAndSet(null);return f==null?"":f;}
        @JavascriptInterface public void key(int k){link.key(k);}
        @JavascriptInterface public int poll(){Integer k=link.inputs.poll();return k==null?-1:k;}
    }

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WifiManager wifi=(WifiManager)getApplicationContext().getSystemService(WIFI_SERVICE);
        if(wifi!=null)lock=wifi.createMulticastLock("MiliRoom");
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(0xff401725);
        root.setFitsSystemWindows(true);
        web=new WebView(this);
        root.addView(web);setContentView(root);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req){
                return !req.getUrl().toString().startsWith(BASE);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                Uri uri=req.getUrl();
                if(uri.toString().startsWith(BASE)){
                    String path=uri.getPath().substring(1);
                    if(path.matches("[A-Za-z0-9_./-]+")&&!path.contains("..")){
                        String type=path.endsWith(".html")?"text/html":path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":"text/plain";
                        try{return new WebResourceResponse(type,"UTF-8",getAssets().open(path));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Missing",null,new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){bridge.stop();}
        });
        web.addJavascriptInterface(bridge,"MiliLink");
        web.loadUrl(BASE+"index.html");
    }
    @Override public void onBackPressed(){
        if((BASE+"index.html").equals(web.getUrl()))finish();
        else web.loadUrl(BASE+"index.html");
    }
    @Override protected void onPause(){web.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();web.onResume();}
    @Override protected void onDestroy(){bridge.stop();web.destroy();super.onDestroy();}
}
