/** Sample bill text, as pdf.js reads it. */

export const MERCURY_BILL = `Tax Invoice 5000000001
Tax Invoice Date 7 August 2026
Access your account online at:
Chat to us on weekdays between 8am-6.30pm
Hi there, here's your latest bill due 25 August 2026.
Opening balance
$0.00
+
Current bill
$1,009.02
includes GST
of $130.31
=
Amount due
$1,009.02
Current bill charges
Electricity   $888.02
Broadband   $111.00
Other Charges and Credits   $10.00
MR R EXAMPLE
1 EXAMPLE WAY
EXAMPLETON
AUCKLAND 0600
Your account number 130000077
OPENING BALANCE SUMMARY
Previous bill   $937.14
28 Jul 2026   Direct Debit Bank One off payment   $937.14 credit
Opening balance total   $0.00
ELECTRICITY
Location   1 EXAMPLE WAY, EXAMPLETON, AUCKLAND
ICP   0001234567UNB2X
Billing period   8 Jul 2026 - 5 Aug 2026
Next approximate read date   4 Sep 2026
Your total usage for the last 365 days is 29002 units (kWh).
CHARGE TYPE
Anytime   3602.71 kWh x 19.55 cents   $704.33
Daily Fixed Charge   29 Days x 234.00 cents   $67.86
Subtotal   $772.19
GST   $115.83
ELECTRICITY TOTAL   $888.02
Meter number   Previous reading   Latest reading   Multiplier
240000487   113134 (actual)   116737 (estimate)   1
BROADBAND
Location   1 EXAMPLE WAY
Username   3Yxx000000AbCdEFGHij
CHARGE TYPE   BILLING PERIOD
Broadband   1 Aug 2026 - 31 Aug 2026   $96.52
Subtotal   $96.52
GST   $14.48
BROADBAND TOTAL   $111.00
Page 2 of 3
OTHER CHARGES AND CREDITS
DATE   DESCRIPTION   AMOUNT   GST   TOTAL
07 Aug 26   Router (Balance to be
charged=45.00)
$5.00   -   $5.00
07 Aug 26   Router (Balance to be
charged=45.00)
$5.00   -   $5.00
OTHER CHARGES AND CREDITS TOTAL   $10.00
PAYMENT SLIP
Account name   MR R EXAMPLE
Account number   130000077
Pay by internet banking: 01-0999-0000007-01
Amount due by 25 August 2026   $1,009.02
Amount paid   $.............................
Page 3 of 3`;

export const WATER_BILL = `1 Example Street, Auckland, Auckland 1010, NEW ZEALAND
Ph: 09 000 0000
Tenancy Invoice: Robin Example
Example Property Services - Example Realty ABN 9400 1234 56789   Generated on 24/08/2026 9:19 am
Corp. Licence Number: Licensee Name & Number: Sam Example   Page 1 of 1
Tenancy – Statement of Outstanding Items
Statement as at 9:19 am 24/08/2026
Invoice #   Due   Description   Total   Amount   Paid/Credited   Outstanding
400001   2/09/2026   Water for 17/7/2026-17/8/2026 (74.00 kL at
$2.460/kL) - $182.04   Wastewater for 17/7/2026-
17/8/2026 (58.09 kL at $4.280/kL) -
$248.6317/7/202617/8/2026
$430.67   $0.00   $430.67
Total Outstanding:   $430.67
Held for Tenancy: $0.00
Payment Advice
Account Name: Example Property Services Ltd
BSB: 12-3000
Account #: 0000001-00
Please include your Tenancy Reference in the funds transfer description : 100001
Issued On:   24/08/2026
Due By:   2/09/2026
Robin Example
Tax Invoice #:   400001
1 Example Way
AUCKLAND Auckland 0600
NEW ZEALAND
Property: 1 Example Way, Auckland, Auckland 0600, NEW ZEALAND
Item #   Description   Amount   GST   Paid/Credited   Balance
1   Water for 17/7/2026-17/8/2026 (74.00 kL at
$2.460/kL) - $182.04   Wastewater for 17/7/2026-
17/8/2026 (58.09 kL at $4.280/kL) -
$248.6317/7/202617/8/2026
$430.67   $0.00   $0.00   $430.67
$430.67   $0.00   $0.00   $430.67`;

export const WATER_BILL_DOUBLED = WATER_BILL.replace(
  `1   Water for 17/7/2026-17/8/2026 (74.00 kL at
$2.460/kL) - $182.04   Wastewater for 17/7/2026-
17/8/2026 (58.09 kL at $4.280/kL) -`,
  `1   Water for 1/7/2026-1/8/2026 (74.00 kL at
$2.460/kL) - $182.04   Wastewater for 1/7/2026-
1/8/2026 (58.09 kL at $4.280/kL) -`,
);
