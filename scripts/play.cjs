// Plays the packed game with real key presses and real touches, and says what happened.
const { chromium } = require('playwright'), path = require('path'), out = process.argv[2] || '.'
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], url = 'file://' + path.join(__dirname, '../dist/packet-loss.html')
;(async () => {
  const b = await chromium.launch({ args })
  const info = (p) => p.evaluate(() => { const r = nc.run.player; return { z: +r.pos.z.toFixed(1), y: +r.pos.y.toFixed(1), v: +r.speed.toFixed(1), yaw: +r.yaw.toFixed(2), mode: r.mode, gate: nc.run.gate, falls: nc.run.falls, card: document.querySelector('#card').innerText.slice(0, 30) } })
  const keys = async () => {
    const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', (e) => console.log('ERR', e.message))
    await p.goto(url); await p.waitForTimeout(800)
    await p.click('[data-go=courses]'); await p.click('[data-go=one]'); await p.keyboard.down('KeyW'); await p.waitForTimeout(2500); console.log('keys: running', await info(p))
    await p.mouse.move(240, 100); await p.mouse.move(300, 100); await p.waitForTimeout(300); console.log('keys: looked', await info(p))
    await p.keyboard.press('KeyR'); await p.waitForTimeout(200); console.log('keys: restarted', await info(p))
    await p.keyboard.press('KeyP'); await p.waitForTimeout(300); console.log('keys: paused', await info(p))
    await p.click('[data-go=on]'); await p.waitForTimeout(300); console.log('keys: on again', await info(p))
    await p.evaluate(() => nc.useBot()); await p.close()
  }
  const thumbs = async () => {
    const c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message))
    await p.goto(url); await p.waitForTimeout(800); await p.screenshot({ path: out + '/phone-title.png' })
    await p.tap('[data-go=practice]'); await p.tap('[data-go=yard]'); const s = await c.newCDPSession(p)
    const t = (type, pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts })
    await t('touchStart', [{ x: 150, y: 260, id: 1 }]); await t('touchMove', [{ x: 150, y: 200, id: 1 }]); await p.waitForTimeout(1500); console.log('touch: running', await info(p))
    await t('touchStart', [{ x: 150, y: 200, id: 1 }, { x: 765, y: 310, id: 2 }]); await p.waitForTimeout(250); console.log('touch: jump', await info(p)); await p.screenshot({ path: out + '/phone-play.png' })
    await t('touchMove', [{ x: 150, y: 200, id: 1 }, { x: 700, y: 310, id: 2 }]); await p.waitForTimeout(200); console.log('touch: looked while jumping', await info(p))
    await t('touchEnd', []); await c.close()
  }
  await Promise.all([keys(), thumbs()]); await b.close()
})()
