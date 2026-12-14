#include <cmath>
#include <random>
#include <cstdio>
#include <algorithm>
using namespace std;
const int W=2592,H=1728;
float rgb[H][W][3];
double gauss(double a,double b){return exp(-a*a/b/b);}
double mixer(double a,double b,double t){return a+(b-a)*t;}
void strand(double X,double Y,int x, double c,double bright,double width){
 const double map[][3]={{.12,.04,1},{.02,.25,1},{0,1,.92},{.1,.65,1},{.25,.10,1},{.56,.04,1},{.98,.025,.74},{1,.10,.31},{1,.40,.11},{1,.82,.12}};
 c=clamp(c,0.,8.999);int k=floor(c);
 double col[3];for(int i=0;i<3;i++)col[i]=mixer(map[k][i],map[k+1][i],c-k);
 double y0=H*Y;
 for(int s=0;s<3;s++){
 double bd=width*(s==0?1:s==1?9.:62.);
 int lo=max(0,int(y0-2.4*bd)),hi=min(H,int(y0+2.4*bd)+1);
 for(int y=lo;y<hi;y++){
 double m=bright*gauss(y-y0,bd)*(s==0?1.23:s==1?.029:.0042);
 for(int i=0;i<3;i++)rgb[y][x][i]+=m*col[i];
 }
 }
}
int main(){
 mt19937 g(401);normal_distribution<double>rnd;
 for(int x=0;x<W;x++){
 double u=x/double(W);
 for(int i=0;i<=146;i++){
 double t=i/146.;
 double r=u-.125*sin(5*t-1.7)+.051*cos(9*t+2.3);
 double y=.695-.365*gauss(r-.79,.204)-.12*gauss(r-.055,.175)-.167*gauss(r-1.23,.33);
 y+=.125*sin(5.65*t-1.2+5.5*u)+.038*sin(9*t+9*u)+.115*(t-.5);
 double b=(.38+.46*pow(.5+.5*sin(6.1*t+4*u),2)+.32*pow(.5+.5*sin(31*t+9*u),3))*(.46+.6*gauss(u-.8,.33));
 if(i%11==0)b*=1.32;
 strand(u,y,x,.65+u*5.9+1.84*sin(3.6*t-2.6+u*2.3)+.55*sin(8*u+5*t),b,1.04);
 }
 for(int i=0;i<=106;i++){
 double t=i/106.;
 double y=.68+.03*cos(12*u+4*t)-.24*gauss(u-.79+.21*sin(4*t+2),.22)-.09*gauss(u-.29,.21)+.089*cos(5*t+6*u+.9)+.053*t;
 double b=.13+.21*pow(.5+.5*sin(11*t+5*u),2);
 strand(u,y,x,2.9+3.3*u-1.75*sin(4*t+.1),b,1.);
 }
 for(int y=0;y<H;y++){
 double v=y/double(H);
 double bloom=gauss(u-.74,.43)*gauss(v-.39,.29);
 double n=rnd(g)*1.38;
 for(int a=0;a<3;a++){
 double p=rgb[y][x][a];double bg[]={5+8*bloom,5+3*bloom,12+24*bloom};
 auto val=(unsigned char)clamp(bg[a]+n+248*(1-exp(-1.25*p)),0.,255.);
 rgb[y][x][a]=val;
 }
 }
 }
 for(int y=0;y<H;y++)for(int x=0;x<W;x++)for(int a=0;a<3;a++)putchar((int)rgb[y][x][a]);
}
