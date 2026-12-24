(() => {
  const ns = 'http://www.w3.org/2000/svg';
  class EquipmentVisual extends HTMLElement {
    connectedCallback() {
      if (this.svg) return;
      this.innerHTML = '<details><summary>Equipment views</summary><p><label>View <select><option value="2d">2D schematic</option><option value="3d">3D equipment</option><option value="internal">3D internal schematic</option></select></label> <label>Rotate <input type="range" min="-45" max="45" value="25"></label></p><svg viewBox="0 0 640 290" width="100%" role="img"></svg><small>Illustrative equipment and connections. Use the exact nameplate and manufacturer drawings for wiring and installation.</small></details>';
      this.svg = this.querySelector('svg');
      this.view = this.querySelector('select');
      this.angle = this.querySelector('input');
      this.view.options[2].hidden = this.dataset.kind !== 'transformer';
      this.addEventListener('input', () => this.draw());
      this.draw();
    }

    draw() {
      const svg = this.svg;
      if (!svg) return;
      svg.replaceChildren();
      const kind = this.dataset.kind;
      const transformer = kind === 'transformer';
      const threeD = this.view.value !== '2d';
      this.angle.disabled = !threeD;
      svg.setAttribute('aria-label', kind + ' equipment schematic');
      const add = (tag, attrs, label) => {
        const element = document.createElementNS(ns, tag);
        for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
        if (label) element.textContent = label;
        svg.append(element);
      };
      const text = (x, y, label) => add('text', {x,y,fill:'#edf7ff','font-size':13}, label);
      const line = (x1,y1,x2,y2) => add('line', {x1,y1,x2,y2,stroke:'#9fd9ff','stroke-width':2});
      const box = (x,y,w,h,color) => {
        const dx = threeD ? Number(this.angle.value) * 0.85 : 0;
        const dy = threeD ? -17 : 0;
        if (threeD) {
          add('polygon',{points:`${x},${y} ${x+dx},${y+dy} ${x+w+dx},${y+dy} ${x+w},${y}`,fill:'#829bb0'});
          const edge = dx < 0 ? x : x+w;
          add('polygon',{points:`${edge},${y} ${edge+dx},${y+dy} ${edge+dx},${y+h+dy} ${edge},${y+h}`,fill:'#32485e'});
        }
        add('rect',{x,y,width:w,height:h,rx:3,fill:color,stroke:'#a9c4da'});
      };
      add('rect',{width:640,height:290,rx:12,fill:'#132538'});
      if (transformer) {
        const phases = document.getElementById('tr_ph')?.value === '1' ? 1 : 3;
        if (this.view.value === '3d') {
          box(230,75,170,135,'#546b7e');
          for(let x=249;x<391;x+=14) line(x,100,x,182);
          text(239,235,'Transformer enclosure');
          return;
        }
        if (threeD) box(200,54,230,170,'#283e51');
        for(let phase=0;phase<phases;phase++){
          const y=90+phase*48;
          line(125,y,230,y);
          line(401,y,500,y);
          text(92,y+5,'P'+(phase+1));
          text(510,y+5,'S'+(phase+1));
          for(const x of [230,345]){
            add('path',{d:`M${x} ${y} q7 -18 14 0 t14 0 t14 0 t14 0`,fill:'none',stroke:'#ffc176','stroke-width':3});
          }
        }
        line(310,68,310,208);
        line(322,68,322,208);
        text(118,235,'Primary windings');
        text(404,235,'Secondary windings');
        text(128,265,'Conceptual winding pairs · phase links depend on the exact transformer');
        return;
      }
      const count = kind === 'rack' ? Number(this.dataset.count || 0) : 1;
      const panel = kind === 'starter' || kind === 'rack';
      const motor = (x,y,label) => {
        box(x,y,65,34,'#34728a');
        for(let dx=9;dx<56;dx+=9) line(x+dx,y+6,x+dx,y+28);
        line(x+65,y+17,x+76,y+17);
        text(x,y+53,label);
      };
      if (panel) {
        box(46,48,186,171,'#3d5269');
        box(65,68,62,26,'#607083');
        text(72,86,'Disconnect');
        box(65,113,140,41,'#28536a');
        const controller = this.dataset.controller || 'Contactor + overload';
        text(74,138,controller);
        if (controller === 'VFD' || controller === 'Soft starter') {
          box(170,120,24,11,'#172c40');
          for (let i=0;i<3;i++) line(171+i*8,141,171+i*8,149);
        } else {
          for (let i=0;i<3;i++) add('circle',{cx:172+i*9,cy:144,r:2.5,fill:'#ffc176'});
        }
        box(65,170,140,22,'#477286');
        text(75,186,'Output terminals');
        line(230,182,270,182);
      }
      if (kind === 'rack') {
        if (!count) return text(300,145,'Enter motor current to show equipment.');
        for (const y of [121,222]) line(281,y,604,y);
        line(281,56,281,222);
        line(604,56,604,222);
        line(270,182,281,182);
        for(let index=0;index<count;index++){
          const x=290+(index%3)*102,y=69+Math.floor(index/3)*100;
          motor(x,y,'Motor '+(index+1));
        }
        text(287,262,'Illustrative mounted equipment rack');
      } else {
        const x=panel ? 330 : 280;
        motor(x,110,this.dataset.motor || (kind === 'dc' ? 'DC motor' : 'AC motor'));
        if (panel) { line(270,182,270,126); line(270,126,x,126); }
      }
    }
  }
  customElements.define('equipment-visual', EquipmentVisual);

  const sync = () => {
    const rack = document.querySelector('equipment-visual[data-kind="rack"]');
    if (rack) rack.dataset.count = Array.from({length:6},(_,i) => document.getElementById('mm'+(i+1)+'_flc'))
      .filter(input => Number(input?.value) > 0).length;
    document.querySelectorAll('equipment-visual').forEach(view => view.draw());
  };
  document.addEventListener('input', event => {
    if (event.target.id === 'tr_ph' || /^mm[1-6]_flc$/.test(event.target.id)) sync();
  });
  document.addEventListener('toggle', event => {
    if (event.target.closest('equipment-visual')) sync();
  }, true);
  sync();
})();
