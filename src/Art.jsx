import React from 'react'
const paths={
 box:'M12 2.8 21 7.7v9L12 22l-9-5.3v-9z M3 7.7l9 5 9-5 M12 12.7V22',
 save:'M12 3v12m-5-5 5 5 5-5 M4 16v4h16v-4',undo:'m8 5-5 5 5 5 M4 10h10a6 6 0 0 1 6 6',redo:'m16 5 5 5-5 5 M20 10H10a6 6 0 0 0-6 6',
 parts:'M8 3h8v6H8z M7 12H3v7h4z M10 12h4v9h-4z M17 12h4v7h-4z',motion:'m14 7-4 5 4 3-2 6 M10 12l-3 5H3 M13 8l4 4 4-2 M5 10l4-3h4 M16 3h.1',
 plus:'M12 5v14 M5 12h14',minus:'M5 12h14',chev:'m9 6 6 6-6 6',layer:'m2 8 10-5 10 5-10 5z M3 12l9 5 9-5 M3 16l9 5 9-5',eraser:'m3 14 10-10 8 8-9 9H9z M7 10l8 8 M12 21h9',
 focus:'M9 3H3v6 M15 3h6v6 M3 15v6h6 M21 15v6h-6',mouse:'M7 10V8a5 5 0 0 1 10 0v8a5 5 0 0 1-10 0z M12 4v5',palette:'M12 3a9 9 0 1 0 0 18c3 0 0-4 3-4h2c6 0 5-14-5-14z M7 10h.1 M11 7h.1 M16 9h.1',check:'m5 12 4 4 10-10',grid:'M3 3h18v18H3z M9 3v18 M15 3v18 M3 9h18 M3 15h18'
}
export function Icon({name,size=18}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>}
export function Cube({color='#ac91ff',size=28}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32"><g fill={color}><path d="m16 2 13 7-13 7L3 9z"/><path d="m3 11 12 6.5V31L3 24z" opacity=".8"/><path d="m17 17.5 12-6.5v13L17 31z" opacity=".58"/></g></svg>}
export function Figure({selected='head',tiny=false}){
 const body=[['leftLeg',17,39,7,17],['rightLeg',25,39,7,17],['torso',17,21,15,17],['leftArm',8,21,7,17],['rightArm',34,21,7,17],['head',17,4,15,15]]
 return <svg aria-hidden="true" className={tiny?'tiny':'figure'} viewBox="0 0 48 60">{body.map(([id,x,y,w,h])=><g key={id} fill={selected===id?'#ac91ff':'#41424e'} stroke={selected===id?'#d0beff':'#60616e'} strokeWidth={tiny?1:.7}><rect x={x} y={y} width={w} height={h}/><path d={`M${x} ${y}l4 -2h${w}l-4 2z`} opacity=".9"/><path d={`M${x+w} ${y}l4 -2v${h}l-4 2z`} opacity=".62"/></g>)}</svg>
}
export function Skeleton(){return <svg className="skeleton" viewBox="0 0 96 76" aria-hidden="true"><g fill="none" stroke="#6b647c" strokeWidth="1.5"><path d="m52 18-7 22-12 11-11 13m23-24 13 9 3 16M50 24l-14 3-8-7m22 4 12 8 12-3"/><circle cx="54" cy="12" r="6"/></g>{[[50,24],[45,40],[33,51],[58,49],[36,27],[62,32],[22,64],[61,65],[74,29],[28,20]].map(([x,y])=><circle key={x} cx={x} cy={y} r="2.1" fill="#aaa0bf"/>)}</svg>}

