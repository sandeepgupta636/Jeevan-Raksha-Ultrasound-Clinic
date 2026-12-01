export function PageHero({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <section className="bg-[#07222b] py-14 text-white sm:py-20">
      <div className="site-container max-w-6xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#9fc3c9]">
          {eyebrow}
        </p>
        <h1 className="mt-4 max-w-4xl text-4xl font-bold sm:text-5xl lg:text-6xl">
          {title}
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-[#d3e4e7]">
          {description}
        </p>
      </div>
    </section>
  );
}
