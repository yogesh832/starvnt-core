/** Shared page scaffolding for Vendor OS sections. */
export function Page({ title, sub, action, children, wide = false, hideHeading = false }) {
  return (
    <div className={`vendor-work-page p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-6 space-y-5 w-full ${wide ? '@container/profile min-w-0' : 'max-w-5xl overflow-x-hidden'}`}>
      {!hideHeading && <div className="vendor-work-page-heading flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0">
          <h1 className={`font-bold ${wide ? 'text-2xl sm:text-3xl leading-tight text-navy wrap-anywhere' : 'text-xl sm:text-2xl truncate'}`}>{title}</h1>
          {sub && <p className={`text-muted ${wide ? 'mt-2 text-base leading-relaxed wrap-anywhere' : 'mt-0.5 text-sm leading-relaxed break-words'}`}>{sub}</p>}
        </div>
        {action}
      </div>}
      {children}
    </div>
  );
}

export function Card({ title, extra, children, className = '', ...props }) {
  return (
    <div className={`bg-white rounded-2xl p-4 sm:p-5 shadow-sm ${className}`} {...props}>
      {(title || extra) && (
        <div className="flex items-center justify-between mb-3 gap-2">
          {title && <h2 className="font-bold text-[15px]">{title}</h2>}
          {extra}
        </div>
      )}
      {children}
    </div>
  );
}
