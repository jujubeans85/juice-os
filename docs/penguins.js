// Original vector starters. Paint in a transparent 1024 × 1024 logical square.
(() => {
  'use strict';
  const ink='#100e20', plum='#29233d', snow='#fff9e9', ice='#c6d1ef';
  const yolk='#ffbb32', red='#ff5237', orange='#ff8027', mint='#6ff3cf';
  function paint(g, style) {
    g.save();
    g.lineJoin=g.lineCap='round';
    function draw(shape,fill,stroke,width) {
      if(fill){g.fillStyle=fill;g.fill(shape)}
      if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke(shape)}
    }
    const p=(d,c,s=ink,w=22)=>draw(new Path2D(d),c,s,w);
    const flat=(d,c)=>p(d,c,null);
    const line=(d,c=ink,w=20)=>p(d,null,c,w);
    function oval(x,y,rx,ry,c,a=0,s=null,w=18){
      const o=new Path2D(); o.ellipse(x,y,rx,ry,a,0,2*Math.PI); draw(o,c,s,w);
    }
    function tilt(x,y,a){g.translate(x,y);g.rotate(a);g.translate(-x,-y)}
    function eye(x,y) {
      oval(x,y,45,64,ink);
      oval(x+13,y-25,15,18,'white');
      oval(x-15,y+23,8,8,'white');
    }
    function beak(x,y) {
      g.save(); g.translate(x,y);
      p('M-120 0 Q-28 205 84 30 L105 -9Z',orange,ink,19);
      p('M-123 -2 Q-80 -86 11 -76 Q76 -72 116 -11 Q41 53 -123 -2Z',yolk,ink,20);
      line('M-65 -31 Q-40 -54 -2 -52',snow,12);
      g.restore();
    }
    function phones(){
      const arc='M158 575 C76 -95 914 -74 868 596';
      line(arc,ink,98);line(arc,red,57);
      line('M201 249 Q305 60 542 89',yolk,15);
      g.save();tilt(858,580,.14);
      p('M811 432 Q953 392 957 551 L957 615 Q953 729 804 706Z',red);
      line('M901 483 Q934 514 926 596',yolk,15);
      g.restore();
    }
    function ear(){
      g.save();tilt(175,606,-.16);
      p('M139 434 Q156 399 238 415 Q295 428 293 546 V689 Q289 807 165 770Z',plum);
      p('M163 437 Q222 433 228 508 L230 692 Q224 762 163 754 Q60 743 61 592 Q60 447 163 437Z',red);
      oval(139,593,51,112,orange,0,ink);
      line('M90 522 Q110 466 164 466',snow,15);
      line('M129 571 L129 614',yolk,20);
      g.restore();
    }
    function shades(){
      p('M246 470 Q456 438 561 480 Q702 445 839 467 L838 522 L812 531 Q785 687 682 669 Q606 667 587 553 Q569 525 549 553 Q524 686 412 677 Q304 672 289 540 L249 528Z',ink);
      flat('M320 502 Q427 484 529 510 Q513 648 422 643 Q336 643 320 502 M603 508 Q695 484 790 502 Q778 642 694 636 Q618 637 603 508','#6540e4');
      flat('M326 541 L387 495 L458 495 L344 582Z M365 614 L490 502 L514 507 L385 632Z M610 540 L669 495 L735 494 L629 580Z M652 610 L761 499 L782 500 L672 630Z',mint);
    }
    function cap(){
      p('M155 383 C148 201 292 79 494 78 Q844 77 857 374Z','#ab89ff');
      line('M349 320 Q361 136 474 83 M642 298 Q629 155 533 83',ink,15);
      oval(502,83,82,66,mint,0,ink,22);
      p('M140 309 Q498 172 865 295 Q904 335 884 444 Q537 344 140 466 Q107 397 140 309Z',mint);
      line('M175 334 Q494 217 842 320',snow,17);
      for(let x=180;x<860;x+=48){
        const y=355+.00036*(x-520)**2;
        line('M'+x+' '+y+'v-45',ink,12);
      }
    }
    if(style===1){g.translate(1024,0);g.scale(-1,1)}
    tilt(512,610,[-.105,-.045,.11][style]);
    if(style===0)phones();
    if(style===1){
      g.translate(-30,-9);g.scale(1.065,1.065);
      p('M392 202 Q324 138 278 143 Q354 69 484 153 Q460 92 406 67 Q561 39 589 194Z',plum);
    }
    p('M23 1190 Q122 913 145 568 C158 288 304 166 491 166 Q800 166 841 539 Q861 854 1007 1190Z',plum,ink,26);
    flat('M116 1190 Q248 889 208 517 Q247 876 380 887 Q466 887 504 1190Z',ink);
    p('M264 1160 Q279 989 374 865 C149 656 339 158 562 427 C762 188 929 621 759 831 Q932 985 921 1170Z',ice,ink,18);
    flat('M345 1138 Q336 935 416 867 C183 677 357 195 562 445 C760 215 904 623 721 828 Q837 944 839 1140Z',snow);
    if(style===1)shades();
    else{
      eye(443,551);
      if(style===2)line('M655 575 Q703 508 759 562',ink,31);
      else eye(700,543);
      oval(395,660,47,25,'#ff9876',-.12);
      oval(747,642,39,23,'#ff9876',.08);
    }
    beak(589,style===1?766:684);
    if(style===0){
      line('M316 268 Q364 225 442 218','#5f5479',19);
      line('M170 740 C184 967 440 883 418 1104',ink,30);
      line('M170 740 C184 967 440 883 418 1104',red,12);
      ear();
    }
    if(style===2){
      cap();
      p('M720 1128 C658 976 870 625 945 689 Q1045 776 865 1111',plum);
      line('M821 864 Q863 776 910 743','#5f5479',19);
    }
    g.restore();
  }
  window.JuicePenguins=['DJ','Shades','Beanie'].map((name,i)=>({name,paint:ctx=>paint(ctx,i)}));
})();
