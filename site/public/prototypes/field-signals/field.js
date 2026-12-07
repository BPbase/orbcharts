import { pulse, tau, surface, mountTerrain } from './terrain.js'
const ink = ['#5145eb','#FF8742','#11BED4','#DB4E9B','#c49b21','#6386cf']
const terrain = document.querySelector('#terrain')
const reader = document.querySelector('#reading')
const slider = document.querySelector('#decoding')
mountTerrain(terrain)
function decode(){
  const {ctx,w,h}=surface(reader),t=Number(slider.value)/100
  document.querySelector('#percent').textContent=slider.value+'%'
  const space=w/7,mid=h*.48
  pulse.forEach((value,i)=>{
    const radius=(i+1)*Math.min(w,h)*.052
    ctx.strokeStyle=ink[i];ctx.lineWidth=2+value*.035;ctx.lineCap='round'
    ctx.beginPath()
    for(let k=0;k<=100;k++){
      const u=k/100,a=u*tau-Math.PI/2
      const x=(w*.5+radius*Math.cos(a))*(1-t)+space*(i+1)*t
      const y=(mid+radius*Math.sin(a))*(1-t)+(h*.82-u*value*h*.0068)*t
      if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)
    }
    ctx.stroke()
    if(t>.65){
      ctx.globalAlpha=(t-.65)/.35;ctx.fillStyle='#282337';ctx.textAlign='center';ctx.font='13px monospace'
      ctx.fillText(String(value),space*(i+1),h*.82-value*h*.0068-10)
      ctx.fillText('0'+(i+1),space*(i+1),h*.94);ctx.globalAlpha=1
    }
  })
}
slider.addEventListener('input',decode)
new ResizeObserver(decode).observe(reader)
