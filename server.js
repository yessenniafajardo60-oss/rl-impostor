const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(path.join(__dirname, "public")));

const mechanics = [
  "Flip Reset","Musty Flick","Breezi Flick","Ceiling Shot","Air Dribble",
  "Double Tap","Wave Dash","Speed Flip","Half Flip","Stall","Psycho",
  "Kuxir Twist","Zap Dash","Ground Pinch","Ceiling Pinch","Musty Double Tap",
  "Reset Musty","Hel Jump","Tornado Spin","Redirect","Flick","45° Flick",
  "Front Flip","Backboard Read","Air Roll Shot","Delayed Flick","Sidewall Double Tap"
];
const rooms = new Map();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function code() { let s=""; for(let i=0;i<5;i++) s += alphabet[Math.floor(Math.random()*alphabet.length)]; return s; }
function cleanName(v) { return String(v || "").trim().slice(0,18).replace(/[<>]/g,""); }
function publicPlayers(room) { return [...room.players.values()].map(p=>({id:p.id,name:p.name,ready:p.ready})); }
function sendLobby(room) { io.to(room.code).emit("lobby", {code:room.code, players:publicPlayers(room), started:room.started, hostId:room.hostId}); }

io.on("connection", socket => {
  socket.on("createRoom", ({name}, cb) => {
    name=cleanName(name); if(!name) return cb?.({error:"Escribe tu nombre."});
    let c; do { c=code(); } while(rooms.has(c));
    const room={code:c,hostId:socket.id,players:new Map(),started:false,word:null,impostorIds:[]};
    room.players.set(socket.id,{id:socket.id,name,ready:true});
    rooms.set(c,room); socket.join(c); socket.data.room=c;
    cb?.({ok:true,code:c}); sendLobby(room);
  });
  socket.on("joinRoom", ({code:c,name}, cb) => {
    c=String(c||"").toUpperCase().trim(); name=cleanName(name);
    const room=rooms.get(c);
    if(!room) return cb?.({error:"No existe esa sala."});
    if(room.started) return cb?.({error:"La partida ya comenzó."});
    if(!name) return cb?.({error:"Escribe tu nombre."});
    if(room.players.size>=12) return cb?.({error:"La sala está llena (máximo 12)."});
    if([...room.players.values()].some(p=>p.name.toLowerCase()===name.toLowerCase())) return cb?.({error:"Ese nombre ya está en la sala."});
    room.players.set(socket.id,{id:socket.id,name,ready:true}); socket.join(c); socket.data.room=c;
    cb?.({ok:true,code:c}); sendLobby(room);
  });
  socket.on("startGame", ({impostors}, cb) => {
    const room=rooms.get(socket.data.room);
    if(!room || room.hostId!==socket.id) return cb?.({error:"Solo quien creó la sala puede iniciar."});
    if(room.started) return cb?.({error:"La partida ya comenzó."});
    const count=Math.max(1,Math.min(3,Number(impostors)||1));
    if(room.players.size<3) return cb?.({error:"Necesitan al menos 3 jugadores."});
    if(count>=room.players.size) return cb?.({error:"Debe haber menos impostores que jugadores."});
    room.word=mechanics[Math.floor(Math.random()*mechanics.length)];
    const ids=[...room.players.keys()].sort(()=>Math.random()-.5);
    room.impostorIds=ids.slice(0,count); room.started=true;
    for(const [id,p] of room.players) {
      io.to(id).emit("yourRole", room.impostorIds.includes(id)
        ? {impostor:true,word:null}
        : {impostor:false,word:room.word});
    }
    io.to(room.code).emit("gameStarted");
    cb?.({ok:true});
    sendLobby(room);
  });
  socket.on("newRound", cb => {
    const room=rooms.get(socket.data.room);
    if(!room || room.hostId!==socket.id) return cb?.({error:"Solo quien creó la sala puede reiniciar."});
    room.started=false; room.word=null; room.impostorIds=[];
    sendLobby(room); cb?.({ok:true});
  });
  socket.on("disconnect",()=>{
    const c=socket.data.room, room=rooms.get(c); if(!room) return;
    room.players.delete(socket.id);
    if(room.players.size===0){rooms.delete(c);return;}
    if(room.hostId===socket.id) room.hostId=room.players.keys().next().value;
    sendLobby(room);
  });
});

const PORT=process.env.PORT||3000;
server.listen(PORT,()=>console.log(`RL Impostor listo en puerto ${PORT}`));
