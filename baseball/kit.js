// Slots without a bought item wear the club kit: home colours, the player's
// own name and number, cap in the field and helmet at bat. The catcher and
// the first baseman bring their own mitts, and the catcher wears the pads.
export const CATCHER=2,FIRST=3     // roster slots, in the order P C 1B 2B …
// The umpires' navy polo and grey slacks. The plate umpire adds a mask over
// the cap and two ball bags.
export const officials=kit=>({
  top:{tpl:'polo',theme:kit('#1d2a3a','#8fc6dc','#0c121d')},
  bottom:{tpl:'slacks',theme:kit('#6a727e','#4b525c')},
  socks:{tpl:'crew',theme:kit('#191d25','#191d25')},
  shoes:{tpl:'sneaker',theme:kit('#1b1f27','#30353f','#1b1f27')},
  hat:{tpl:'cap',theme:kit('#161f2c','#e6ebf2','#8fc6dc')},
  guard:{tpl:'umpire',theme:kit('#1d2a3a','#8fc6dc','#0c121d')}
})
export function uniform(kit,{main,dark,light,name:club},number,name,slot){
  const cream='#fff4df',cloth='#f1eee4'
  return {
    top:{tpl:'jersey',theme:kit(main,light,dark),print:{team:club,name,number,fill:cream,line:dark}},
    bottom:{tpl:'baseball',theme:kit(cloth,main,main)},
    socks:{tpl:'team',theme:kit(dark,main,'#ffffff')},
    shoes:{tpl:'cleats',theme:kit('#252d3d','#e9edf3',main)},
    hat:{tpl:'cap',theme:kit(main,'#fff6d9',light)},
    helmet:{tpl:'helmet',theme:kit(main,'#fff6d9',light)},
    gloves:{tpl:{[CATCHER]:'catcher',[FIRST]:'first'}[slot]??'mitt',theme:kit('#a5652f','#f0d9a8','#7b4219')},
    bat:{tpl:'wood',theme:kit('#d8a45c','#7b4a22',dark)},
    ...slot===CATCHER&&{guard:{tpl:'catcher',theme:kit(main,light,dark)}}
  }
}
