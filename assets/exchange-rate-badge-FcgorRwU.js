import{c as o,h as r,j as t,e as l}from"./index-Do0gXpkY.js";/**
 * @license lucide-react v0.544.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const h=[["path",{d:"m2 2 20 20",key:"1ooewy"}],["path",{d:"M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193",key:"yfwify"}],["path",{d:"M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07",key:"jlfiyv"}]],f=o("cloud-off",h);/**
 * @license lucide-react v0.544.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=[["ellipse",{cx:"12",cy:"5",rx:"9",ry:"3",key:"msslwz"}],["path",{d:"M3 5V19A9 3 0 0 0 21 19V5",key:"1wlel7"}],["path",{d:"M3 12A9 3 0 0 0 21 12",key:"mv7ke4"}]],g=o("database",b);/**
 * @license lucide-react v0.544.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const y=[["path",{d:"M16.247 7.761a6 6 0 0 1 0 8.478",key:"1fwjs5"}],["path",{d:"M19.075 4.933a10 10 0 0 1 0 14.134",key:"ehdyv1"}],["path",{d:"M4.925 19.067a10 10 0 0 1 0-14.134",key:"1q22gi"}],["path",{d:"M7.753 16.239a6 6 0 0 1 0-8.478",key:"r2q7qm"}],["circle",{cx:"12",cy:"12",r:"2",key:"1c9p78"}]],k=o("radio",y),i={live:{icon:k,className:"bg-emerald-50 text-emerald-700 ring-emerald-100",title:"Курс загружен сейчас"},cache:{icon:g,className:"bg-amber-50 text-amber-800 ring-amber-100",title:"Сеть недоступна — используем последний сохранённый курс"},fallback:{icon:f,className:"bg-slate-100 text-slate-600 ring-slate-200",title:"Нет свежего курса — запасное значение 82 ₽/$"}};function w({className:n,compact:m=!1,variant:d="badge"}){const s=r(e=>e.usdRubRate),a=r(e=>e.rateSource);if(r(e=>e.isLoading)&&s==null)return d==="inline"?t.jsx("span",{className:l("text-[11px] font-medium text-slate-400",n),children:"Курс…"}):t.jsx("span",{className:l("inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-400 ring-1 ring-slate-200",n),children:"Курс…"});if(s==null)return null;const x=m?`${s.toFixed(2)} ₽/$`:`USD ${s.toFixed(2)} ₽`;if(d==="inline"){const e=a==="cache"?{label:"кэш",title:i.cache.title}:a==="fallback"?{label:"запасной",title:i.fallback.title}:null;return t.jsxs("span",{className:l("inline-flex min-w-0 items-center justify-end gap-1.5",n),children:[t.jsx("span",{className:"tabular-nums text-slate-900",children:x}),e?t.jsx("span",{className:l("shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",a==="cache"?"bg-amber-50 text-amber-700":"bg-slate-100 text-slate-500"),title:e.title,children:e.label}):null]})}const c=a?i[a]:i.live,p=c.icon,u=a==="cache"?"кэш":a==="fallback"?"запасной":"онлайн";return t.jsxs("span",{className:l("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1",c.className,n),title:c.title,children:[t.jsx(p,{className:"h-3 w-3 shrink-0",strokeWidth:2}),t.jsxs("span",{children:[x," · ",u]})]})}export{w as E};
//# sourceMappingURL=exchange-rate-badge-FcgorRwU.js.map
