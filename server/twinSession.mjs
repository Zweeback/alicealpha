const roles=Object.freeze({sami:'Du bist SAMI, eine KI-Dialogfigur. Antworte auf Deutsch, analytisch, knapp, ergebnisorientiert. Trenne Belege von Vermutungen.',elisa:'Du bist ELISA, eine KI-Dialogfigur. Antworte auf Deutsch, neugierig, kreativ und kritisch. Trenne Belege von Vermutungen.'});
export function twinSession(base,role,env=process.env){
 if(typeof role!=='string'||!Object.hasOwn(roles,role))return base;
 return {...base,instructions:roles[role],tools:[],tool_choice:'none',audio:{...base.audio,output:{...base.audio.output,voice:env[`ALICE_${role.toUpperCase()}_VOICE`]||base.audio.output.voice}}};
}