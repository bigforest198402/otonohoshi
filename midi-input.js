export class MidiInput {
 constructor({requestAccess, noteOn, noteOff, onPorts}) {
  this.requestAccess=requestAccess;
  this.noteOn=noteOn;
  this.noteOff=noteOff;
  this.onPorts=onPorts;
  this.ports=new Set();
  this.pressed=new Map();
  this.closed=false;
 }
 async open() {
  const access=await this.requestAccess({sysex:false});
  if (this.closed) return;
  this.access=access;
  this.access.onstatechange=()=>this.updatePorts();
  this.updatePorts();
 }
 updatePorts() {
  if (this.closed) return;
  const incoming=new Set([...this.access.inputs.values()].filter(port=>port.state==='connected'));
  for (const port of this.ports) {
   if (incoming.has(port)) continue;
   port.onmidimessage=null;
   this.clearFor(port.id);
  }
  for (const port of incoming) {
   if (!this.ports.has(port)) port.onmidimessage=event=>this.message(port.id,event.data);
  }
  this.ports=incoming;
  this.onPorts([...incoming]);
 }
 message(portId,data) {
  if (this.closed || data?.length!==3) return;
  const [status,note,value]=data;
  const type=status & 0xf0;
  const channel=status & 0x0f;
  if (type===0xb0 && (note===120 || note===123)) {
   this.clearFor(portId,channel);
   return;
  }
  if (note>127 || (type!==0x90 && type!==0x80)) return;
  const key=JSON.stringify([portId,channel]);
  const keys=this.pressed.get(note)??new Set();
  if (type===0x90 && value>0) {
   const first=keys.size===0;
   keys.add(key);
   this.pressed.set(note,keys);
   if (first) this.noteOn(note);
  } else if (keys.delete(key) && !keys.size) {
   this.pressed.delete(note);
   this.noteOff(note);
  }
 }
 clearFor(portId,channel) {
  for (const [note,keys] of this.pressed) {
   for (const key of keys) {
    const [port,chan]=JSON.parse(key);
    if (port===portId && (channel===undefined || chan===channel)) keys.delete(key);
   }
   if (!keys.size) {
    this.pressed.delete(note);
    this.noteOff(note);
   }
  }
 }
 releaseAll() {
  for (const note of this.pressed.keys()) this.noteOff(note);
  this.pressed.clear();
 }
 close() {
  this.closed=true;
  if (this.access) this.access.onstatechange=null;
  for (const port of this.ports) port.onmidimessage=null;
  this.ports.clear();
  this.releaseAll();
 }
}
