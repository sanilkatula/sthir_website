// One compact site header contains navigation and account access. Keep all
// behavior external for the CSP.
export function mountSiteShell(window) {
  const document=window.document,navbar=document.getElementById('navbar');
  const skip=document.getElementById('skip-to-lab');
  function measure(){
    const headerHeight=navbar.getBoundingClientRect().height;
    if(headerHeight)document.body.style.setProperty('--lab-header-height',headerHeight+'px');
  }
  function onResize(){measure();}
  function onScroll(){navbar.classList.toggle('nav-scrolled',window.scrollY>50);}
  function onSkip(event){event.preventDefault();focusLabHeading(window);}
  window.addEventListener('resize',onResize);window.addEventListener('scroll',onScroll,{passive:true});skip.addEventListener('click',onSkip);
  const observer=window.ResizeObserver?new window.ResizeObserver(measure):null;
  observer?.observe(navbar);measure();onScroll();
  return ()=>{observer?.disconnect();window.removeEventListener('resize',onResize);window.removeEventListener('scroll',onScroll);skip.removeEventListener('click',onSkip);};
}

export function focusLabHeading(window) {
  const document=window.document,heading=document.querySelector('#lab-main [data-lab-heading]')||document.getElementById('lab-main');
  heading.focus({preventScroll:true});
  const headerHeight=document.getElementById('navbar')?.getBoundingClientRect().height||64;
  const top=heading.getBoundingClientRect().top+(window.scrollY||0)-headerHeight-24;
  try{window.scrollTo({top:Math.max(0,top),behavior:'instant'});}catch{}
}
