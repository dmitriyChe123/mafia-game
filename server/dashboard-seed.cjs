const {recordGame}=require('./dist/game/history.js');
recordGame('fixture-table','civilians',Array.from({length:8},(_,i)=>({
    user_id:'p'+i, display_name:'Player '+i, role:i<2?'mafia':'civilian'
})));