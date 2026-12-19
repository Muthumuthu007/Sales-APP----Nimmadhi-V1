export function salaryCalendar(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Select a valid salary month.');
  const [year, monthNumber] = month.split('-').map(Number);
  if (year < 1000) throw new Error('Select a valid salary year.');
  const calendarDays = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  let sundays = 0;
  for (let day = 1; day <= calendarDays; day++) {
    if (new Date(Date.UTC(year, monthNumber - 1, day)).getUTCDay() === 0) sundays++;
  }
  return { calendarDays, sundays, workingDays: calendarDays - sundays };
}

export function eligibleSundays(attendanceDays, sundays) {
  if (!Number.isInteger(attendanceDays) || attendanceDays < 0 ||
      !Number.isInteger(sundays) || sundays < 0) throw new Error('Attendance and Sundays must be non-negative whole numbers.');
  if (attendanceDays < 10) return 0;
  const excluded = attendanceDays >= 24 ? 0 : attendanceDays >= 20 ? 1 : attendanceDays >= 15 ? 2 : 3;
  return Math.max(0, sundays - excluded);
}

export function attendanceSalary(monthlySalary, workingDays, attendanceDays, sundays) {
  if (!Number.isInteger(workingDays) || workingDays <= 0) throw new Error('Working days must be a positive whole number.');
  const text = String(monthlySalary);
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error('Salary must be a non-negative amount with at most two decimal places.');
  const [whole, fraction = ''] = text.split('.');
  const salaryCents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  const paidSundays = eligibleSundays(attendanceDays, sundays);
  const divisor = BigInt(workingDays);
  const roundedPay = days => Number((salaryCents * BigInt(days) * 2n + divisor) / (2n * divisor)) / 100;
  const attendancePay = roundedPay(attendanceDays);
  const sundayPay = roundedPay(paidSundays);
  // Round the final combined amount once; do not multiply a rounded daily rate.
  const baseSalary = roundedPay(attendanceDays + paidSundays);
  return { dailyRate: roundedPay(1), attendanceDays, paidSundays,
    absentDays: Math.max(0, workingDays - attendanceDays),
    absenceDeduction: roundedPay(Math.max(0, workingDays - attendanceDays)),
    roundingAdjustment: Math.round((baseSalary - attendancePay - sundayPay) * 100) / 100 || 0,
    attendancePay, sundayPay, baseSalary };
}

export function travelAllowancePay(monthlyAllowance, attendanceDays) {
  return attendanceSalary(monthlyAllowance, 26, attendanceDays, 0).attendancePay;
}

export function earlyClosingPayDeduction(baseRate, isMonthly, hours) {
  const ratePaise = BigInt(Math.round(Number(baseRate) * 100));
  const divisor = isMonthly ? 260n : 10n;
  return Number((ratePaise * BigInt(hours) * 2n + divisor) / (2n * divisor)) / 100;
}

export function netSalaryPay({ base = 0, travelPay = 0, ot = 0, allowances = 0, salesIncentive = 0, deductions = 0, esiPfDeduction = 0, advanceRecovery = 0, earlyClosingDeduction = 0 }) {
  return Math.round((Number(base) + Number(travelPay) + Number(ot) + Number(allowances) + Number(salesIncentive) - Number(deductions) - Number(esiPfDeduction) - Number(advanceRecovery) - Number(earlyClosingDeduction)) * 100) / 100;
}

export function buildEmployeeSalarySummary(emp, month, calendar = salaryCalendar(month)) {
    // The backend returns remuneration under `salary`; keep compatibility
    // with earlier flat records as well.
    const salary = emp.salary || emp;
    const isMonthly = salary.salaryModel === 'MONTHLY';
    const baseRate = isMonthly ? (salary.basicSalary || 0) : (salary.perDayRate || 0);
    const incentive = emp.incentive || {};
    const presentDays = incentive.payrollPresentDays ?? incentive.presentDays ?? 0;
    const salaryDeductionHours = incentive.salaryDeductionHours || 0;
    const otHours = 0;
    const calculation = isMonthly ? attendanceSalary(baseRate, 26, presentDays, calendar.sundays) : { dailyRate: baseRate, attendancePay: baseRate * presentDays, sundayPay: 0, paidSundays: 0, absentDays: 0, baseSalary: baseRate * presentDays };
    const base = calculation.baseSalary;
    const earlyClosingDeduction = earlyClosingPayDeduction(baseRate, isMonthly, salaryDeductionHours);
    const travelPay = travelAllowancePay(salary.monthlyTravelAllowance || 0, presentDays);
    const ot = otHours * (salary.overtimeRate || 0);
    const allowances = salary.allowancesDefault !== undefined && salary.allowancesDefault !== null ? salary.allowancesDefault : 0;
    const deductions = salary.deductionsDefault !== undefined && salary.deductionsDefault !== null ? salary.deductionsDefault : 0;
    const salesIncentive = incentive.salesIncentive || 0;
    const esiPfDeduction = Number(salary.monthlyEsiPfAmount || 0);
    const advanceRecovery = Number(emp.advances?.advanceRecovery || 0);
    const netSalary = netSalaryPay({ base, travelPay, ot, allowances, salesIncentive, deductions, esiPfDeduction, advanceRecovery, earlyClosingDeduction });

    return {
      ...emp,
      ...salary,
      ...calculation,
      ...emp.advances,
      advanceRecovery,
      salaryMonth: month,
      monthSundays: calendar.sundays,
      presentDays,
      payrollPendingDays: incentive.payrollPendingDays || 0,
      salaryDeductionHours,
      earlyClosingDeduction,
      otHours,
      baseSalary: base,
      otPay: ot,
      travelPay,
      allowances,
      deductions,
      esiPfDeduction,
      salesIncentive,
      netSalary
    };
}
