// Balloone G5 — rede Wi-Fi, comandos, video e motores.
// ESP32 Arduino core 3.x; WebSocketsServer (Links2004); Freenove ESP32-WROVER-DEV v1.6.
#include <WiFi.h>
#include <WebSocketsServer.h>
#include <esp_camera.h>
#include <esp_http_server.h>
#include <esp_system.h>
#include <ctype.h>
#include <stdlib.h>
#include <string.h>
#include "paginas.h"  // gerado por "npm run firmware"; ver firmware/gerar-paginas.mjs

#ifndef BALLOONE_AP_PASSWORD
#define BALLOONE_AP_PASSWORD "123456789"
#endif
#ifndef BALLOONE_CONTROL_TOKEN
#define BALLOONE_CONTROL_TOKEN "balloone"
#endif
static const char* SSID="BALLOONE_G5";
// Sem comando por STOP_MS: os motores param, mas a conexao continua.
// Sem comando por SESSION_MS: a conexao cai, para outro aparelho poder entrar.
static constexpr uint32_t STOP_MS=500;
static constexpr uint32_t SESSION_MS=5000;
static constexpr uint8_t NO_OWNER=255;
WebSocketsServer ws(81);
// Porta 80: paginas da interface. Porta 82: video. Ficam separados porque o
// /stream nunca termina e prenderia o servidor, que atende um pedido por vez.
httpd_handle_t pageServer=nullptr,streamServer=nullptr;
uint8_t owner=NO_OWNER;
uint32_t lastRx=0,lastSeq=0;
bool hasSeq=false,armed=false;
char desired[8]="STOP";
// Quadros enviados pelo video atual, para a media de FPS em /fps.
// O video vai por TCP: o quadro que sai do robo chega na tela.
volatile uint32_t streamStart=0,streamFrames=0;
volatile bool streamOn=false;
// Camera da Freenove ESP32-WROVER-DEV v1.6 (igual ao CAMERA_MODEL_WROVER_KIT dos exemplos)
#define PWDN_GPIO_NUM -1
#define RESET_GPIO_NUM -1
#define XCLK_GPIO_NUM 21
#define SIOD_GPIO_NUM 26
#define SIOC_GPIO_NUM 27
#define Y9_GPIO_NUM 35
#define Y8_GPIO_NUM 34
#define Y7_GPIO_NUM 39
#define Y6_GPIO_NUM 36
#define Y5_GPIO_NUM 19
#define Y4_GPIO_NUM 18
#define Y3_GPIO_NUM 5
#define Y2_GPIO_NUM 4
#define VSYNC_GPIO_NUM 25
#define HREF_GPIO_NUM 23
#define PCLK_GPIO_NUM 22

// Pinos do esquematico (eletronica/esquematico-eletronica.pdf).
#define MOTOR_IN1_PIN 13   // ponte H, motor P1
#define MOTOR_IN2_PIN 14   // ponte H, motor P1
#define MOTOR_IN3_PIN 32   // ponte H, motor P2
#define MOTOR_IN4_PIN 33   // ponte H, motor P2
#define LED_CONEXAO_PIN 2  // LED branco, com resistor de 330 ohms

// Ajustes da montagem. Se o teste mostrar o contrario, troque 0 por 1 e grave de novo.
#define TROCA_LADOS 0  // 0: P1 e a roda esquerda. 1: P1 e a roda direita.
#define INVERTE_P1 0   // 1 se o motor P1 girar ao contrario
#define INVERTE_P2 0   // 1 se o motor P2 girar ao contrario

// Cada motor tem dois fios de comando na ponte H.
// Sentido: 1 frente (fio A ligado), -1 tras (fio B ligado), 0 parado (os dois desligados).
void driveMotor(uint8_t pinA,uint8_t pinB,int dir,bool invert){
  if(invert)dir=-dir;
  digitalWrite(pinA,dir>0?HIGH:LOW);
  digitalWrite(pinB,dir<0?HIGH:LOW);
}
void driveWheels(int left,int right){
  driveMotor(MOTOR_IN1_PIN,MOTOR_IN2_PIN,TROCA_LADOS?right:left,INVERTE_P1);
  driveMotor(MOTOR_IN3_PIN,MOTOR_IN4_PIN,TROCA_LADOS?left:right,INVERTE_P2);
}
// LEFT e RIGHT giram no lugar: uma roda para frente e a outra para tras.
// Em aberto: se o firmware travar, nada desliga os motores (parada garantida).
void applyMotor(const char* cmd) {
  if(strcmp(desired,cmd)!=0) Serial.printf("MOTOR=%s\n",cmd);
  snprintf(desired,sizeof(desired),"%s",cmd);
  if(!strcmp(cmd,"FWD"))driveWheels(1,1);
  else if(!strcmp(cmd,"BACK"))driveWheels(-1,-1);
  else if(!strcmp(cmd,"LEFT"))driveWheels(-1,1);
  else if(!strcmp(cmd,"RIGHT"))driveWheels(1,-1);
  else driveWheels(0,0);
}
// Motivo do ultimo reset. BROWNOUT: a tensao caiu (por exemplo, quando os motores ligam).
// PANIC ou WATCHDOG: erro ou travamento no firmware. POWERON: ligou pela chave ou pelo botao.
const char* resetReason(){
  switch(esp_reset_reason()){
    case ESP_RST_POWERON: return "POWERON";
    case ESP_RST_BROWNOUT: return "BROWNOUT";
    case ESP_RST_PANIC: return "PANIC";
    case ESP_RST_INT_WDT: case ESP_RST_TASK_WDT: case ESP_RST_WDT: return "WATCHDOG";
    case ESP_RST_SW: return "SOFTWARE";
    default: return "OUTRO";
  }
}
void stopSafe(){applyMotor("STOP");armed=false;}
void resetSession(){stopSafe();owner=NO_OWNER;hasSeq=false;lastSeq=0;lastRx=0;}
void sendError(uint8_t client,const char* error){ws.sendTXT(client,error);}

void onWs(uint8_t client,WStype_t type,uint8_t* payload,size_t len){
  if(type==WStype_DISCONNECTED){if(owner==client)resetSession();return;}
  if(type!=WStype_TEXT)return;
  // formato: TOKEN,SEQ,CMD (sem espacos), limite fixo.
  if(len<5 || len>110){sendError(client,"ERR:FORMAT");return;}
  char msg[112];memcpy(msg,payload,len);msg[len]='\0';
  char* c1=strchr(msg,',');if(!c1){sendError(client,"ERR:FORMAT");return;}
  *c1='\0';char* c2=strchr(c1+1,',');if(!c2){sendError(client,"ERR:FORMAT");return;}
  *c2='\0';const char* token=msg;const char* seqText=c1+1;const char* cmd=c2+1;
  if(strchr(cmd,',') || strcmp(token,BALLOONE_CONTROL_TOKEN)!=0){sendError(client,"ERR:AUTH_OR_FORMAT");return;}
  if(owner!=NO_OWNER && owner!=client){sendError(client,"ERR:BUSY");return;}
  size_t digits=strlen(seqText);
  if(digits==0 || digits>10){sendError(client,"ERR:SEQ");return;}
  for(size_t i=0;i<digits;i++)if(!isdigit((unsigned char)seqText[i])){sendError(client,"ERR:SEQ");return;}
  char* end=nullptr;unsigned long long parsed=strtoull(seqText,&end,10);
  if(*end!='\0' || parsed>UINT32_MAX){sendError(client,"ERR:SEQ");return;}
  uint32_t seq=(uint32_t)parsed;
  if(strcmp(cmd,"STOP") && strcmp(cmd,"FWD") && strcmp(cmd,"BACK") && strcmp(cmd,"LEFT") && strcmp(cmd,"RIGHT")){sendError(client,"ERR:CMD");return;}
  if(hasSeq && (int32_t)(seq-lastSeq)<=0){sendError(client,"ERR:STALE");return;}
  // Somente STOP autenticado pode adquirir uma sessao nova.
  if(owner==NO_OWNER && strcmp(cmd,"STOP")){sendError(client,"ERR:NEED_STOP");return;}
  owner=client;lastSeq=seq;hasSeq=true;lastRx=millis();
  if(!armed){if(strcmp(cmd,"STOP")){sendError(client,"ERR:NEED_STOP");return;}armed=true;}
  applyMotor(cmd);
  char reply[64];snprintf(reply,sizeof(reply),"ACK:%lu:%lu:%s",(unsigned long)seq,(unsigned long)millis(),desired);
  ws.sendTXT(client,reply);
}

// Entrega um arquivo de paginas.h. "/" vira "/index.html" e "/simples" vira "/simples/index.html".
esp_err_t pageHandler(httpd_req_t* req){
  char path[128];size_t n=strcspn(req->uri,"?");
  if(n==0 || n>=sizeof(path)-12){httpd_resp_send_404(req);return ESP_OK;}
  memcpy(path,req->uri,n);path[n]='\0';
  if(path[n-1]=='/')strcat(path,"index.html");
  else if(!strchr(strrchr(path,'/'),'.'))strcat(path,"/index.html");
  for(const Pagina& p:PAGINAS){
    if(strcmp(p.caminho,path))continue;
    httpd_resp_set_type(req,p.tipo);
    httpd_resp_set_hdr(req,"Content-Encoding","gzip");
    return httpd_resp_send(req,(const char*)p.dados,p.tamanho);
  }
  httpd_resp_send_404(req);return ESP_OK;
}
esp_err_t streamHandler(httpd_req_t* req){
  httpd_resp_set_type(req,"multipart/x-mixed-replace;boundary=frame");
  httpd_resp_set_hdr(req,"Access-Control-Allow-Origin","*");
  // Video nao autenticado: rede AP privada e isolamento fisico sao obrigatorios.
  // Video novo: a contagem de quadros recomeca.
  streamFrames=0;streamStart=millis();streamOn=true;
  while(true){
    camera_fb_t* fb=esp_camera_fb_get();if(!fb){streamOn=false;return ESP_FAIL;}
    char header[100];int n=snprintf(header,sizeof(header),"--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n",(unsigned)fb->len);
    esp_err_t e=httpd_resp_send_chunk(req,header,n);
    if(e==ESP_OK)e=httpd_resp_send_chunk(req,(const char*)fb->buf,fb->len);
    if(e==ESP_OK)e=httpd_resp_send_chunk(req,"\r\n",2);
    esp_camera_fb_return(fb);
    if(e!=ESP_OK)break;
    streamFrames++;
    vTaskDelay(pdMS_TO_TICKS(70));
  }
  streamOn=false;
  return ESP_OK;
}
// Media de FPS desde o inicio do video atual, em texto (ex.: "13.6"). Sem video: "0.0".
esp_err_t fpsHandler(httpd_req_t* req){
  uint32_t ms=millis()-streamStart;
  float fps=(streamOn && ms>0)?streamFrames*1000.0f/ms:0;
  char text[16];snprintf(text,sizeof(text),"%.1f",fps);
  httpd_resp_set_type(req,"text/plain");
  httpd_resp_set_hdr(req,"Access-Control-Allow-Origin","*");  // para o "npm run dev"
  return httpd_resp_sendstr(req,text);
}
void setup(){
  // Antes de tudo: motores parados e LED apagado, para as rodas nao darem tranco no boot.
  const uint8_t outputs[]={MOTOR_IN1_PIN,MOTOR_IN2_PIN,MOTOR_IN3_PIN,MOTOR_IN4_PIN,LED_CONEXAO_PIN};
  for(uint8_t pin:outputs){pinMode(pin,OUTPUT);digitalWrite(pin,LOW);}
  Serial.begin(115200);resetSession();
  Serial.printf("RESET=%s\n",resetReason());
  if(strlen(BALLOONE_AP_PASSWORD)<8 || strstr(BALLOONE_AP_PASSWORD,"ALTERE_") || strstr(BALLOONE_CONTROL_TOKEN,"ALTERE_")){
    Serial.println("CONFIG_INSEGURA: configure senha e token no firmware antes de iniciar");return;
  }
  camera_config_t c={};c.ledc_channel=LEDC_CHANNEL_0;c.ledc_timer=LEDC_TIMER_0;
  c.pin_d0=Y2_GPIO_NUM;c.pin_d1=Y3_GPIO_NUM;c.pin_d2=Y4_GPIO_NUM;c.pin_d3=Y5_GPIO_NUM;
  c.pin_d4=Y6_GPIO_NUM;c.pin_d5=Y7_GPIO_NUM;c.pin_d6=Y8_GPIO_NUM;c.pin_d7=Y9_GPIO_NUM;
  c.pin_xclk=XCLK_GPIO_NUM;c.pin_pclk=PCLK_GPIO_NUM;c.pin_vsync=VSYNC_GPIO_NUM;c.pin_href=HREF_GPIO_NUM;
  c.pin_sccb_sda=SIOD_GPIO_NUM;c.pin_sccb_scl=SIOC_GPIO_NUM;c.pin_pwdn=PWDN_GPIO_NUM;c.pin_reset=RESET_GPIO_NUM;
  c.xclk_freq_hz=20000000;c.pixel_format=PIXFORMAT_JPEG;c.frame_size=FRAMESIZE_QVGA;c.jpeg_quality=16;c.fb_count=1;
  esp_err_t cameraResult=esp_camera_init(&c);
  if(cameraResult!=ESP_OK)Serial.printf("CAMERA_ERROR=0x%x\n",cameraResult);
  WiFi.mode(WIFI_AP);
  if(!WiFi.softAP(SSID,BALLOONE_AP_PASSWORD,6,0,1)){Serial.println("AP_ERROR");return;}
  Serial.print("IP=");Serial.println(WiFi.softAPIP());
  ws.begin();ws.onEvent(onWs);
  // A placa tem 16 conexoes ao todo: os limites abaixo deixam espaco para o WebSocket.
  // lru_purge_enable: com o limite cheio, fecha a conexao parada ha mais tempo.
  httpd_config_t pageCfg=HTTPD_DEFAULT_CONFIG();pageCfg.server_port=80;pageCfg.max_open_sockets=5;
  pageCfg.lru_purge_enable=true;pageCfg.uri_match_fn=httpd_uri_match_wildcard;
  // O /fps vem antes do curinga "/*", senao o curinga responde por ele.
  httpd_uri_t fpsUri={};fpsUri.uri="/fps";fpsUri.method=HTTP_GET;fpsUri.handler=fpsHandler;
  httpd_uri_t pageUri={};pageUri.uri="/*";pageUri.method=HTTP_GET;pageUri.handler=pageHandler;
  if(httpd_start(&pageServer,&pageCfg)!=ESP_OK || httpd_register_uri_handler(pageServer,&fpsUri)!=ESP_OK
     || httpd_register_uri_handler(pageServer,&pageUri)!=ESP_OK)Serial.println("PAGE_SERVER_ERROR");
  if(cameraResult==ESP_OK){httpd_config_t cfg=HTTPD_DEFAULT_CONFIG();cfg.server_port=82;cfg.ctrl_port=32769;cfg.stack_size=8192;
    cfg.max_open_sockets=2;cfg.lru_purge_enable=true;
    if(httpd_start(&streamServer,&cfg)==ESP_OK){httpd_uri_t uri={};uri.uri="/stream";uri.method=HTTP_GET;uri.handler=streamHandler;
      if(httpd_register_uri_handler(streamServer,&uri)!=ESP_OK)Serial.println("STREAM_REGISTER_ERROR");}
  }
}
void loop(){
  // A parada precede o processamento de mensagens em caso de atraso.
  if(owner!=NO_OWNER){
    uint32_t idle=millis()-lastRx;
    if(idle>SESSION_MS){resetSession();Serial.println("FAILSAFE_TIMEOUT");ws.disconnect();}
    else if(idle>STOP_MS && strcmp(desired,"STOP")){Serial.println("FAILSAFE_STOP");applyMotor("STOP");}
  }
  ws.loop();
  // LED de conexao aceso enquanto um piloto controla o robo.
  digitalWrite(LED_CONEXAO_PIN,owner!=NO_OWNER?HIGH:LOW);
  delay(1);
}
