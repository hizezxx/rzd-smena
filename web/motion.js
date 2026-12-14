// Кривая световой волны строится в SVG один раз. В движении меняются только её слои.
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const control = document.querySelector('#movement');
let userPaused = false;
try { userPaused = localStorage.getItem('movement') === 'off'; } catch { /* Работает и без хранилища. */ }
const reduced = () => preference.matches || userPaused;
function applyMotionPreference(){
  document.body.classList.toggle('still', reduced());
  control.disabled=preference.matches;
  control.setAttribute('aria-pressed',String(!reduced()));
  control.title=preference.matches?'Движение отключено в системе':userPaused?'Включить анимацию':'Отключить анимацию';
  if(reduced()) {
    document.getAnimations().forEach(a=>a.cancel());
    document.querySelectorAll('.travelling-mark').forEach(el=>el.remove());
    const wave=document.querySelector('.silk');
    if(wave)wave.style.transform='';
  }
}
control.onclick=()=>{
  userPaused=!userPaused;
  try {localStorage.setItem('movement',userPaused?'off':'on');} catch { /* Выбор действует до закрытия страницы. */ }
  applyMotionPreference();
};
preference.addEventListener('change',applyMotionPreference);
applyMotionPreference();
const easing = 'cubic-bezier(.16,1,.3,1)';
const ink = '#111113';
const animate = (element,frames,duration,delay=0) => {
  if (!element || reduced() || !element.animate) return;
  return element.animate(frames,{duration,delay,easing,fill:'backwards'});
};
function ribbon(reverse){
  const paths=[];
  for(let n=0;n<84;n++) {
    const t=n/83, a=(n*1.13).toFixed(2);
    const points=reverse
      ? `M-8 ${144-60*t} C140 ${184-155*t} 190 ${-34+70*t} 315 ${32+44*t} S470 ${208-210*t} 688 ${10+65*t}`
      : `M-4 ${105+27*t} C150 ${114-180*t} 205 ${-123+255*t} 348 ${76+38*t} S515 ${90-200*t} 684 ${18+a*1.3}`;
    paths.push(`<path d="${points}" opacity="${(.18+.74*Math.pow(Math.sin(Math.PI*t),1.25)).toFixed(2)}"/>`);
  }
  return paths.join('');
}
const light=`<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="silk" viewBox="0 0 680 168" preserveAspectRatio="none" fill="none">
 <defs><linearGradient id="lumen"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".18" stop-color="#babbbf" stop-opacity=".4"/><stop offset=".435" stop-color="#fff"/><stop offset=".59" stop-color="#f8f8fb" stop-opacity=".6"/><stop offset=".85" stop-color="#bcc1c8" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
 <g stroke="url(#lumen)" stroke-width=".92">${ribbon(false)}</g>
 <g stroke="url(#lumen)" stroke-width=".63" opacity=".58">${ribbon(true)}</g></svg>`;
export function enterSection(section,direction) {
  const title=document.querySelector('.title');
  if(!title)return;
  title.insertAdjacentHTML('afterbegin',light);
  const wave=title.querySelector('.silk');
  if (preference.matches) return;
  const layers=wave.querySelectorAll('g');
  const drift=section==='summary' ? -1:1;
  animate(layers[0],[{transform:`translateX(${drift*-66}px) scaleY(.5)`,opacity:.35},{transform:'none',opacity:1}],850);
  animate(layers[1],[{transform:`translateX(${drift*48}px) scaleY(1.38)`},{transform:'none'}],1100);
  title.onpointermove=e=>{
    if(e.pointerType!=='mouse'||reduced())return;
    const rect=title.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width-.5, y=(e.clientY-rect.top)/rect.height-.5;
    wave.style.transform=`translate3d(${x*24}px,${y*14}px,0) scaleY(${1+y*.28})`;
  };
  title.onpointerleave=()=>wave.style.transform='';
  const sheet=document.querySelector('.sheet')||document.querySelector('.report-grid');
  animate(sheet,[{transform:`translateX(${direction*12}px)`,opacity:.68},{transform:'none',opacity:1}],260);
  document.querySelectorAll('.barstack').forEach((el,n)=>animate(el,[{transform:'scaleY(0)'},{transform:'scaleY(1)'}],430,Math.min(n,14)*22));
}
export function moveMark(before, selected){
  if(!selected || reduced())return;
  const to=selected.getBoundingClientRect();
  const dx=before?before.left-to.left:0;
  const dy=before?before.top-to.top:0;
  const slide=before && (Math.abs(dx)>2 || Math.abs(dy)>2) && Math.abs(dy)<80;
  if(slide){
    const block=document.createElement('span');
    block.className='travelling-mark';
    selected.append(block);
    const start=`translate(${dx}px,${dy}px) scaleX(${before.width/to.width})`;
    const anim=animate(block,[{transform:start},{transform:'none'}],235);
    if(anim) anim.onfinish=()=>block.remove();
    else block.remove();
    animate(selected,[{backgroundColor:'transparent',color:ink},{backgroundColor:ink,color:'#fff'}],185);
  } else {
    animate(selected,[{clipPath:'inset(0 100% 0 0 round 5px)'},{clipPath:'inset(0 round 5px)'}],195);
  }
  animate(selected.querySelector('svg'),[{transform:'scale(.64)'},{transform:'scale(1.17)',offset:.6},{transform:'none'}],260);
}
export function openDialog(dialog){
  animate(dialog,[{transform:'translateY(14px) scale(.98)',opacity:.5},{transform:'none',opacity:1}],220);
}
