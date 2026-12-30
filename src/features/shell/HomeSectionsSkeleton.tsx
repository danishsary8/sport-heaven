export function HomeSectionsSkeleton() {
  return (
    <div aria-hidden="true" className="mx-auto grid w-full max-w-[1320px] gap-10 px-4 lg:px-8">
      {[6, 4].map(count => (
        <section key={count}>
          <div className="skeleton h-8 w-48 rounded-md" />
          <div className={count === 6
            ? 'mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6'
            : 'mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4'}>
            {Array.from({ length: count }, (_, i) => (
              <div key={i} className={count === 6 ? 'skeleton aspect-square rounded-xl' : 'skeleton aspect-[3/4] rounded-xl'} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
