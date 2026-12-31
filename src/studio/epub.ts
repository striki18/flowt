import { unzipSync, strFromU8 } from "fflate";

// Only unpack the container, package and spine documents. Never load embedded resources.
export async function epub(file: File,cover?:(url:string)=>void, author?:(name:string)=>void) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let remaining = 24 * 1024 * 1024;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (!/\.(xml|opf|xhtml|html|htm)$/i.test(f.name)) return false;
      if ((remaining -= f.originalSize) < 0) throw Error("Expanded book exceeds 24 MB.");
      return true;
    },
  });
  function xml(path: string) {
    if (!files[path])
      throw Error(
        "Missing EPUB chapter. Try a complete EPUB that opens without an app or account lock.",
      );
    const doc = new DOMParser().parseFromString(strFromU8(files[path]), "application/xml");
    if (doc.querySelector("parsererror")) throw Error("Cannot read this EPUB. Try a text export.");
    return doc;
  }
  const path = xml("META-INF/container.xml").querySelector("rootfile")?.getAttribute("full-path");
  if (!path) throw Error("Invalid EPUB package.");
  const pkg = xml(path);
  const creator = pkg.getElementsByTagNameNS("*","creator")[0]?.textContent?.trim();
  if(creator) author?.(creator);
  const manifest = new Map(
    Array.from(pkg.querySelectorAll("manifest > item"), (i) => [
      i.getAttribute("id"),
      i.getAttribute("href"),
    ]),
  );
  if(cover)try{
    const legacy=pkg.querySelector('meta[name="cover"]')?.getAttribute('content')
    const href=pkg.querySelector('item[properties~="cover-image"]')?.getAttribute('href') || (legacy&&manifest.get(legacy))
    if(href){
      const name=decodeURIComponent(new URL(href,'https://book.invalid/'+path).pathname.slice(1))
      const image=unzipSync(bytes,{filter:f=>f.name===name&&f.originalSize<=4000000&&/\.(png|jpe?g|webp)$/i.test(f.name)})[name]
      if(image){
        const source=await createImageBitmap(new Blob([new Uint8Array(image)]),{resizeWidth:340,resizeHeight:480})
        const canvas=document.createElement('canvas')
        canvas.width=340;canvas.height=480
        canvas.getContext('2d')?.drawImage(source,0,0)
        source.close()
        cover(canvas.toDataURL('image/jpeg',.82))
      }
    }
  }catch{/* Missing covers use the local illustration. */}
  const chapters = [];
  for (const item of pkg.querySelectorAll("spine > itemref")) {
    const href = manifest.get(item.getAttribute("idref"));
    if (!href || item.getAttribute("linear") === "no") continue;
    const key = decodeURIComponent(new URL(href, "https://book.invalid/" + path).pathname.slice(1));
    const body = xml(key).querySelector("body");
    if (!body) continue;
    body.querySelectorAll("script,style,svg,nav").forEach((el) => el.remove());
    body.querySelectorAll("p,br,div,h1,h2,h3,li").forEach((el) => el.after("\n"));
    const heading = body.querySelector("h1,h2,h3")?.textContent.trim();
    const bodyText = body.textContent.trim();
    if (heading && heading.length < 140 && bodyText.startsWith(heading)) {
      chapters.push("# " + heading.replace(/\s+/g, " ") + "\n" + bodyText.slice(heading.length));
    } else if (bodyText) chapters.push(bodyText);
  }
  return chapters.join("\n\n").trim();
}
