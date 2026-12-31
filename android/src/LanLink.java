package org.bocapp.mili;

import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;

final class LanLink {
    static final int PORT=28765, MAGIC=0x4d494c31;
    volatile boolean closed,host;
    volatile String phase="start",id="",pin="",address="";
    volatile ServerSocket listener;
    volatile DatagramSocket udp;
    volatile Socket peer;
    final AtomicReference<String> latest=new AtomicReference<>();
    final ArrayBlockingQueue<Integer> inputs=new ArrayBlockingQueue<>(64);
    static void run(Runnable r){new Thread(r,"MiliLAN").start();}
    static boolean local(InetAddress a){
        if(!(a instanceof Inet4Address))return false;
        byte[] b=a.getAddress();
        return a.isSiteLocalAddress()||a.isLinkLocalAddress()||a.isLoopbackAddress()||
            (b[0]==100&&(b[1]&192)==64);
    }
    static List<InterfaceAddress> interfaces(){
        List<InterfaceAddress> result=new ArrayList<>();
        try{
            for(NetworkInterface n:Collections.list(NetworkInterface.getNetworkInterfaces())){
                for(InterfaceAddress a:n.getInterfaceAddresses()){
                    if(local(a.getAddress())&&!a.getAddress().isLoopbackAddress())
                        result.add(n.getName().matches("(wlan|ap|softap|swlan).*")?0:result.size(),a);
                }
            }
        }catch(Exception ignored){}
        return result;
    }
    String status(){return phase+"|"+id+"|"+pin+"|"+address;}
    void stop(){
        closed=true;
        try{if(listener!=null)listener.close();}catch(Exception ignored){}
        try{if(peer!=null)peer.close();}catch(Exception ignored){}
        if(udp!=null)udp.close();
    }
    void key(int n){if(n>=0&&n<=65535&&!inputs.offer(n)){inputs.clear();inputs.offer(n);}}
    void startHost(String game){
        host=true;id=game;
        run(()->{
            try(ServerSocket server=new ServerSocket()){
                listener=server;
                if(closed)return;
                server.setReuseAddress(true);server.bind(new InetSocketAddress(PORT),3);
                pin=String.valueOf(100000+new SecureRandom().nextInt(900000));
                List<InterfaceAddress> nets=interfaces();
                if(!nets.isEmpty())address=nets.get(0).getAddress().getHostAddress();
                phase="wait";run(this::advertise);
                while(!closed){
                    try(Socket s=server.accept()){
                        peer=s;
                        if(closed)return;
                        if(!local(s.getInetAddress()))continue;
                        s.setTcpNoDelay(true);s.setSoTimeout(1800);
                        DataInputStream in=new DataInputStream(s.getInputStream());
                        DataOutputStream out=new DataOutputStream(s.getOutputStream());
                        if(in.readInt()!=MAGIC||in.readInt()!=Integer.parseInt(pin)){
                            out.writeInt(0);continue;
                        }
                        out.writeInt(MAGIC);out.writeUTF(id);
                        s.setSoTimeout(5000);
                        inputs.clear();latest.set(null);phase="live";
                        run(()->write(s,out));
                        while(!closed){
                            int k=in.readInt();
                            if(k>=0)key(k);
                        }
                    }catch(IOException ignored){}
                    finally{inputs.clear();key(0);phase="wait";}
                }
            }catch(Exception e){phase="bind";stop();}
        });
    }
    void advertise(){
        try(DatagramSocket d=new DatagramSocket(PORT)){
            udp=d;
            while(!closed){
                DatagramPacket p=new DatagramPacket(new byte[32],32);
                d.receive(p);
                if(!local(p.getAddress())||!phase.equals("wait"))continue;
                String q=new String(p.getData(),0,p.getLength(),StandardCharsets.US_ASCII);
                if(!q.equals("MILI?"+pin.substring(0,3)))continue;
                p.getData()[4]='!';d.send(p);
            }
        }catch(IOException ignored){} // Manual IPv4 remains available.
    }
    void join(String code,String ip){
        pin=code;
        run(()->{
            try{
                if(!code.matches("[0-9]{6}"))throw new IOException();
                if(!ip.isEmpty()){
                    if(!ip.matches("([0-9]{1,3}\\.){3}[0-9]{1,3}"))throw new IOException();
                    InetAddress a=InetAddress.getByName(ip);
                    if(local(a)&&connect(a))return;
                }else{
                    Set<InetAddress> targets=new HashSet<>();
                    targets.add(InetAddress.getByName(interfaces().isEmpty()?"127.0.0.1":"255.255.255.255"));
                    for(InterfaceAddress a:interfaces())if(a.getBroadcast()!=null)targets.add(a.getBroadcast());
                    try(DatagramSocket d=new DatagramSocket()){
                        udp=d;d.setBroadcast(true);d.setSoTimeout(550);
                        byte[] q=("MILI?"+pin.substring(0,3)).getBytes(StandardCharsets.US_ASCII);
                        for(int i=0;i<8&&!closed;i++){
                            for(InetAddress t:targets)try{d.send(new DatagramPacket(q,q.length,t,PORT));}catch(IOException ignored){}
                            DatagramPacket p=new DatagramPacket(new byte[32],32);
                            try{d.receive(p);}catch(SocketTimeoutException timeout){continue;}
                            String ans=new String(p.getData(),0,p.getLength(),StandardCharsets.US_ASCII);
                            if(p.getPort()==PORT&&local(p.getAddress())&&ans.equals("MILI!"+pin.substring(0,3))&&connect(p.getAddress()))return;
                        }
                    }
                }
            }catch(Exception ignored){}
            phase="missing";
        });
    }
    boolean connect(InetAddress a){
        try(Socket s=new Socket()){
            peer=s;if(closed)return false;
            s.connect(new InetSocketAddress(a,PORT),1600);
            s.setTcpNoDelay(true);s.setSoTimeout(3000);
            DataOutputStream out=new DataOutputStream(s.getOutputStream());
            DataInputStream in=new DataInputStream(new BufferedInputStream(s.getInputStream()));
            out.writeInt(MAGIC);out.writeInt(Integer.parseInt(pin));
            if(in.readInt()!=MAGIC)return false;
            id=in.readUTF();if(!id.matches("g[0-9]{1,3}"))return false;
            address=a.getHostAddress();phase="live";
            run(()->write(s,out));
            while(!closed){
                int n=in.readInt();
                if(n==0)continue;
                if(n<0||n>300000)break;
                byte[] b=new byte[n];in.readFully(b);
                latest.set(new String(b,StandardCharsets.US_ASCII));
            }
        }catch(IOException ignored){}
        if("live".equals(phase)){phase="lost";return true;}
        return false;
    }
    void write(Socket s,DataOutputStream out){
        try{
            long last=0;
            while(!closed&&!s.isClosed()){
                if(host){
                    String frame=latest.getAndSet(null);
                    if(frame==null){
                        if(System.nanoTime()-last<800000000L){Thread.sleep(5);continue;}
                        out.writeInt(0);
                    }else{
                        byte[] b=frame.getBytes(StandardCharsets.US_ASCII);
                        out.writeInt(b.length);out.write(b);
                    }
                    last=System.nanoTime();
                }else{
                    Integer k=inputs.poll(700,TimeUnit.MILLISECONDS);
                    out.writeInt(k==null?-1:k);
                }
            }
        }catch(Exception ignored){try{s.close();}catch(IOException ignored2){}}
    }
}
