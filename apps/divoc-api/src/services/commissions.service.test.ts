import { describe,expect,it } from 'vitest'
import { Prisma } from '@divoc/db'
import { commissionForWindow } from './commissions.service'
const d=(v:number)=>new Prisma.Decimal(v)
describe('commissions follow actual cash',()=>{
  it('recognizes nothing before collection and prorates partial payments',()=>{
    expect(commissionForWindow(d(100),d(30),d(116),d(0),d(0)).toFixed(2)).toBe('0.00')
    expect(commissionForWindow(d(100),d(30),d(116),d(0),d(58)).toFixed(2)).toBe('15.00')
  })
  it('cumulative rounding preserves totals and caps overpayments',()=>{
    const first=commissionForWindow(d(100),d(30),d(116),d(0),d(38.67))
    const second=commissionForWindow(d(100),d(30),d(116),d(38.67),d(77.34))
    const third=commissionForWindow(d(100),d(30),d(116),d(77.34),d(116))
    expect(first.add(second).add(third).toFixed(2)).toBe('30.00')
    expect(commissionForWindow(d(100),d(30),d(116),d(116),d(150)).toFixed(2)).toBe('0.00')
  })
  it('handles courtesy and reverses recognition on a refund',()=>{
    expect(commissionForWindow(d(0),d(30),d(0),d(0),d(0)).toFixed(2)).toBe('0.00')
    expect(commissionForWindow(d(100),d(30),d(116),d(116),d(58)).toFixed(2)).toBe('-15.00')
  })
})
