export function speechWords(text){
  return (text.normalize('NFC').toLowerCase().replaceAll('’',"'")
    .match(/[\p{L}\p{M}\p{N}]+(?:'[\p{L}\p{M}]+)*/gu)||[])
}
