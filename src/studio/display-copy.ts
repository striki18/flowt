// Keep provider identifiers intact in storage and the API protocol. Only format app copy.
export function displayCopy(text:string){
  return text.replace(/\b(?:models\/)?gemini(?:-[a-z0-9._-]+)?(?: live)?\b/gi,'AI').replace(/\bspeaking benchmark\b/gi,'Speaking check')
}
