/** The original artwork is one four-column, three-row sheet of square crops. */
export function TrophyArt({cell, locked=false, className=''}:{cell:number;locked?:boolean;className?:string}) {
  return <div aria-hidden="true" className={'trophy-art '+(locked?'trophy-locked ':'')+className}
    style={{backgroundImage:'url('+import.meta.env.BASE_URL+'images/pact-trophies.webp)',backgroundPosition:(cell%4/3*100)+'% '+(Math.floor(cell/4)/2*100)+'%'}}/>;
}
