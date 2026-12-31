// Supply fixtures only on headless machines without installed voices.
module.exports=async page=>page.evaluate(()=>{
 const synth=window.speechSynthesis
 if(synth.getVoices().some(v=>v.localService) && !window.forceVoiceFixture)return
 const list=['Local one','Local two','Remote test'].map((name,i)=>({
   name,voiceURI:name,lang:'en-US',localService:i<2,default:i===0
 }))
 synth.getVoices=()=>list
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
 synth.dispatchEvent(new Event('voiceschanged'))
})
