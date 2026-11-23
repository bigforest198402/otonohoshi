'use strict';
// YIN difference function: independent of the target notes and song.
function detectPitch(input,sampleRate,threshold=.012){
  const stride=Math.max(1,Math.floor(sampleRate/12000)),size=Math.floor(input.length/stride);
  const data=new Float32Array(size);let mean=0,energy=0;
  for(let i=0;i<size;i++)mean+=input[i*stride];mean/=size;
  for(let i=0;i<size;i++){data[i]=input[i*stride]-mean;energy+=data[i]*data[i];}
  const rms=Math.sqrt(energy/size);if(rms<threshold)return {note:null,rms};
  const rate=sampleRate/stride,min=Math.floor(rate/1100),max=Math.min(Math.floor(rate/60),Math.floor(size/2)-1),length=size-max;
  const difference=new Float32Array(max+1);let sum=0,period=-1;
  for(let tau=1;tau<=max;tau++){
    let d=0;for(let i=0;i<length;i++){const delta=data[i]-data[i+tau];d+=delta*delta;}
    difference[tau]=d;sum+=d;difference[tau]=sum?d*tau/sum:1;
    if(tau>min&&difference[tau-1]<.15&&difference[tau]>=difference[tau-1]){period=tau-1;break;}
  }
  if(period<0)return {note:null,rms};
  const a=difference[period-1],b=difference[period],c=difference[period+1];
  const refined=period+(a-c)/(2*(a-2*b+c)||1),frequency=rate/refined;
  const midi=69+12*Math.log2(frequency/440),note=Math.round(midi);
  if(note<36||note>84||Math.abs(midi-note)>.38)return {note:null,rms};
  return {note,rms,frequency,confidence:1-b};
}
if(typeof module!=='undefined')module.exports={detectPitch};
export {detectPitch};

