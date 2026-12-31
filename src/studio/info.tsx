import {useRef} from "react"
import {createPortal} from "react-dom"

export function Info({title,children}:{title:string;children:string}){
  const dialog=useRef<HTMLDialogElement>(null)
  return <>
    <button type="button" aria-label={"About "+title} className="inline-flex size-9 shrink-0 items-center justify-center align-middle font-sans text-lg font-normal text-muted"
      onClick={event=>{event.preventDefault();event.stopPropagation();dialog.current?.showModal()}}>ⓘ</button>
    {createPortal(<dialog ref={dialog} aria-label={title} className="m-auto w-80 max-w-[90vw] rounded-2xl bg-card p-5 text-foreground backdrop:bg-black/40"
      onClick={event=>{event.stopPropagation();if(event.target===event.currentTarget)dialog.current?.close()}}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="my-3 text-sm">{children}</p>
      <button type="button" className="min-h-11 w-full rounded-full bg-primary text-primary-foreground" onClick={()=>dialog.current?.close()}>Got it</button>
    </dialog>,document.body)}
  </>
}
