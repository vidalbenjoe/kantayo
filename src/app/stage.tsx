/** The TV and a phone, as they look in use. Decoration: the text says it all. */
export function Stage() {
  const line = "Kanta tayo, kahit saan";
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-2xl pb-16">
      <div className="bg-black rounded-sheet border-4 border-gabi-raised p-2">
        <div className="stage-scene relative aspect-video overflow-hidden rounded-pane">
          <p className="absolute top-[7%] right-[5%] text-[clamp(0.6rem,1.6vw,0.9rem)] font-semibold">
            PIN 482 915
          </p>
          <div className="absolute inset-x-0 bottom-[42%] text-center font-bold">
            <p className="relative mx-auto w-fit text-[clamp(1rem,3.4vw,2.3rem)] whitespace-nowrap">
              {line}
              <span className="stage-sung absolute inset-0 text-gumamela">
                {line}
              </span>
            </p>
            <p className="mt-1 text-[clamp(0.85rem,2.7vw,1.8rem)] opacity-80">
              Ikaw na ang susunod!
            </p>
          </div>
        </div>
      </div>
      <div className="absolute right-3 bottom-0 w-[36%] max-w-44 rounded-sheet border-4 border-gabi-raised bg-gabi p-2 text-[clamp(0.55rem,1.5vw,0.8rem)] sm:p-3">
        <p className="font-bold">3 songs waiting</p>
        {["Tita Baby", "Kuya Jun", "Ana"].map((name, index) => (
          <p
            key={name}
            className={`mt-1.5 flex justify-between gap-2 rounded-pane border px-2 py-1 ${index === 0 ? "border-mangga" : "border-gabi-raised"}`}
          >
            <span className="truncate">{name}</span>
            <span className="text-mangga">
              {index === 0 ? "Next" : index + 1}
            </span>
          </p>
        ))}
      </div>
    </div>
  );
}
