package org.bocapp.mili;
import java.util.concurrent.*;
public class LinkTest{
 static void check(boolean b){if(!b)throw new AssertionError();}
 static void waitFor(LanLink l,String phase)throws Exception{
  for(int i=0;i<120;i++){if(l.phase.equals(phase))return;Thread.sleep(50);}
  throw new AssertionError(l.status()+" expected "+phase);
 }
 public static void main(String[] args)throws Exception{
  LanLink h=new LanLink();
  try{
   h.startHost("g3");waitFor(h,"wait");
   LanLink bad=new LanLink();
   bad.join(h.pin.equals("123456")?"654321":"123456","127.0.0.1");waitFor(bad,"missing");bad.stop();
   for(String ip:new String[]{"127.0.0.1",""}){
    LanLink g=new LanLink();
    try{
     g.join(h.pin,ip);waitFor(g,"live");waitFor(h,"live");check(g.id.equals("g3"));
     String payload="A".repeat(160000);
     h.latest.set(payload);g.key(256);g.key(0);
     check(h.inputs.poll(2,TimeUnit.SECONDS)==256);check(h.inputs.poll(2,TimeUnit.SECONDS)==0);
     for(int i=0;i<100&&g.latest.get()==null;i++)Thread.sleep(20);
     check(payload.equals(g.latest.get()));
     System.out.println("PASS "+(ip.isEmpty()?"UDP discovery":"manual")+" frame and input");
    }finally{g.stop();}
    waitFor(h,"wait");
   }
  }finally{h.stop();}
 }
}
