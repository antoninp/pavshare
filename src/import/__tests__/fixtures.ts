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
07 Aug 26   eero device (Balance to be
charged=45.00)
$5.00   -   $5.00
07 Aug 26   eero device (Balance to be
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

export const WATER_BILL_TWO_INVOICES = `1 Example Street, Auckland, Auckland 1010, NEW ZEALAND
Tenancy Invoice: Robin Example
Example Property Services - Example Realty ABN 9400 1234 56789   Generated on 5/08/2026 6:00 pm
Tenancy – Statement of Outstanding Items
Invoice #   Due   Description   Total Amount   Paid/Credited   Outstanding
400003   3/07/2026   Water for 18/4/2026-18/5/2026 (73.00 kL
$2.296/kL) - $167.61   Wastewater for 18/4/2026-
18/5/2026 (57.30 kL $3.994/kL) -
$228.8618/4/202618/5/2026
$396.47   $331.38   $65.09
400002   31/07/2026   Water for 15/6/2026-17/7/2026 (74.00 kL
$2.296/kL) - $169.90   Wastewater for 15/6/2026-
17/7/2026 (58.09 kL $3.994/kL) -
$232.0115/6/202617/7/2026
$401.91   $0.00   $401.91
Total Outstanding:   $467.00
Held for Tenancy: $0.00
Payment Advice
Issued On:   22/07/2026
Due By:   31/07/2026
Tax Invoice #:   400002
Property: 1 Example Way, Auckland, Auckland 0600, NEW ZEALAND
Item #   Description   Amount   GST   Paid/Credited   Balance
1   Water for 15/6/2026-17/7/2026 (74.00 kL
$2.296/kL) - $169.90   Wastewater for 15/6/2026-
17/7/2026 (58.09 kL $3.994/kL) -
$232.0115/6/202617/7/2026
$401.91   $0.00   $0.00   $401.91`;

export const WATER_BILL_RATES_LINE = `1 Example Street, Auckland, Auckland 1010, NEW ZEALAND
Tenancy Invoice: Robin Example
Example Property Services - Example Realty ABN 9400 1234 56789   Generated on 24/04/2026 12:52 pm
Tenancy – Statement of Outstanding Items
Invoice #   Due   Description   Total Amount   Paid/Credited   Outstanding
400005   4/05/2026   Water for 17/3/2026-18/4/2026 (86.00 kL
$2.296/kL) - $197.46   Wastewater for 17/3/2026-
18/4/2026 (67.51 kL $3.994/kL) -
$269.6317/3/202618/4/2026
$467.09   $0.00   $467.09
400006   8/05/2026   Water Rates 17/3/2026 - 18/4/2026   $467.09   $0.00   $467.09
Total Outstanding:   $934.18
Payment Advice
Issued On:   24/04/2026
Due By:   8/05/2026
Tax Invoice #:   400006
Property: 1 Example Way, Auckland, Auckland 0600, NEW ZEALAND
Item #   Description   Amount   GST   Paid/Credited   Balance
1   Water Rates 17/3/2026 - 18/4/2026   $467.09   $0.00   $0.00   $467.09
$467.09   $0.00   $0.00   $467.09`;

export const WATERCARE_BILL = `Account number:
Invoice date:
Due date:
Total due:
Summary
Statement and tax invoice
Watercare
Customer Service
1234567-01
17 Mar 2026
56-892-397
07 Apr 2026
$ 334.12
Property location 1 Example Way Exampleton
Account type Domestic
Opening balance $ 257.22
Payments received $ 257.22 cr
Balance still owing $ 0.00
Water consumption $ 130.87
Wastewater consumption $ 178.69
Wastewater fixed $ 24.56
Balance of current charges $ 334.12
Charge details
Consumption charges Unit rate
Water 57.00 kL $2.296/kL $ 130.87
Wastewater 44.74 kL $3.994/kL $ 178.69
Fixed charges
Wastewater 27 days $332.000 pa $ 24.56
$ 334.12
Consumption details
Meter no. X00A000001 - Consumption period 27 days
This reading 17-Mar-26 2738 Estimate
Last reading 18-Feb-26 2681 Actual
Consumption 57.00kL
Water 57.00kL
Wastewater @78.50% 44.75kL`;

export const WATER_BILL_DOUBLED = WATER_BILL.replace(
  `1   Water for 17/7/2026-17/8/2026 (74.00 kL at
$2.460/kL) - $182.04   Wastewater for 17/7/2026-
17/8/2026 (58.09 kL at $4.280/kL) -`,
  `1   Water for 1/7/2026-1/8/2026 (74.00 kL at
$2.460/kL) - $182.04   Wastewater for 1/7/2026-
1/8/2026 (58.09 kL at $4.280/kL) -`,
);

export const WATER_BILL_COLUMNS = `1 Example Street, Auckland, Auckland 1010, NEW ZEALAND
Ph: 09 000 0000
Tenancy Invoice: Robin Example
Example Property Services - Example Realty ABN 9400 1234 56789   Generated on 22/06/2026 5:02 pm
Issued On:   22/06/2026
Due By:   1/07/2026
Tax Invoice #:   400004
Robin Example
1 Example Way
AUCKLAND Auckland 0600
NEW ZEALAND
Property: 1 Example Way, Auckland, Auckland 0600, NEW ZEALAND
Item #   Description   Amount   GST   Paid/Credited   Balance
1   Water for 18/5/2026-15/6/2026 (61.00 kL   $331.29   $0.00   $0.00   $331.29
$2.296/kL) - $140.06   Wastewater for 18/5/2026-
15/6/2026 (47.88 kL $3.994/kL) -
$191.2318/5/202615/6/2026
$331.29   $0.00   $0.00   $331.29`;

export const MERCURY_SCREENSHOT = `Elechicity usage by month
20
ELECTRICITY .
50
Location 1 EXAMPLE WAY, EXAMPLETON, AUCKLAND  & 75
ICP 0001ITI6IUNB2X ze
Billing period 9 May 2026 - 8 Jun 2026 H -
Next approximate read date 7 Jul 2026 hs
(c) sun Ju Avg Sep ct Nov Dec Jan Fab ar Apr May Jun
BAER ERT ARRAN
Vous orl usage or he ss 365 dys = 28660 uni: (4H).
CHARGE TYPE
Anytime 3114 kWh x 19.55 cents. $608.79
Daily Fixed Charge 31 Days x 234.00 cents $7254
Subtotal $681.33
GST $102.20
ELECTRICITY TOTAL $783.53
Meter number Previous reading Latest reading Multiplier Units used
240100487 106737 (actual) 109851 (actual) 1 3114 kWh
=z BROADBAND
Location 1 EXAMPLE WAY
Username 3Yxx000000AbCdEFGHij
CHARGE TYPE BILLING PERIOD
Broadband 1Jun 2026 - 30 Jun 2026 $96.52
Subtotal $96.52
GST $14.48
BROADBAND TOTAL $1.00
(+) OTHER CHARGES AND CREDITS
DATE DESCRIPTION AMOUNT GsT TOTAL
10Jun 26 cero device (Balance fo be $5.00 - $5.00
charged=55.00)
10Jun 26 cero device (Balance fo be $5.00 - $5.00
charged=55.00)
12 May 26 Late Payment Fee $696 $104 $8.00
OTHER CHARGES AND CREDITS TOTAL $18.00`;


export const MERCURY_SCREENSHOT_JULY = `“7. (A) WERE HERETO HELP.
e \ > a | Our Help Centre makes it easy with FAQs and guides, for more information
Ses visit Mercury
To chat with us online, simply click CHAT WITH US in the bottom right comer
EJ | of our website. Our chatbot TIL! and support team are here to help.
OPENING BALANCE SUMMARY
Previous bill $1490.04
12 Jun 2026 Direct Debit Bank One off payment $577.51 credit
30 Jun 2026 Direct Debit Bank One off payment $912.53 credit
Opening balance total $0.00
Electricity usage by month
#4 ELECTRICITY .
Location 1 EXAMPLE WAY, EXAMPLETON, AUCKLAND 5
ICP 00012345 6HUNB2X Hy 6
Billing period 9 Jun 2026 - 7 Jul 2026 =
Next approximate read date © Aug 2026 ~
Jul Aug Sep Oct Nov Dec Jan Feb Mar Ape May Jun Jul
CHARGE TYPE
Anytime 3283 kWh x 19 55 cents $641.83
Daily Fixed Charge 29 Days x 234 00 cents $67.86
Subtotal $709.69
GST $106.45
ELECTRICITY TOTAL $816.14
Meter number Previous reading Latest reading Multiplier
240000487 109851 (actual) 13134 (actual) 1
The meter readings shown above may not match the billed usage exactly This does not impact your charges
—
% BROADBAND
Location 1 EXAMPLE WAY
Username 3Yxx000000AbCdEFGHij
CHARGE TYPE BILLING PERIOD
Broadband 1Jul 2026 - 31 Jul 2026 $96.52
Subtotal $96.52
GST $14.48
BROADBAND TOTAL $11.00
Ss) Page 2 of 3
<P OTHER CHARGES AND CREDITS
DATE ~~ DESCRIPTION AMOUNT GST TOTAL
09 Jul 26  eero device (Balance to be $5.00 $5.00
charged =50.00})
09 Jul 26  eero device (Balance to be $500 $5.00
charged=50.00)
OTHER CHARGES AND CREDITS TOTAL $10.00`;

export const MERCURY_SCREENSHOT_JULY_FAINT = `IINYY, \ WE'RE HERE TO HELP
YVE RC mon 1 OU eur.
0 0 ou A, ee We RN WE
: Our Help Centre makes if easy with FAQs and guides, for more information
7 hb 4 visit Mercury
/ [2) =e, “To chat with us online, simply click CHAT WITH US in the bottom right comer
ld Qulve of puna Et Our etimbol TI dod prot fabri aed tick o Hains
Previous bill $1490.04
Open ing balance total $0.00
En Electricity usage by month
$4 120.
ELECTRICITY 5
90
Location 1 EXAMPLE WAY, EXAMPLETON, AUCKLAND H Ts
ICP 00012345T6IUNB2X H 60
Billing period 9 Jun 2026 - 7 Jul 2026 ps
Next approximate read date 5 Aug 2026 5 ll
2 Jul Aug Sep Oct Nov Dec Jan Feb Mar Apr May Jun Jul
25 25 25 25 2h 25 2b 26 26 26 26 26 2
Your tata usage for the 1a 365 diya is 29052 units (Wh),
CHARGE TYPE
Anytime 3283 kWh x 19.55 cents $641.83
Daily Fixed Charge 29 Days x 234.00 cents $67.86
Subtotal $709.69
GST $106.45
Meter number Previous reading Latest reading Multiplier
240000487 109851 (actual) 13134 (actual) 1
The meter readings shown above may not match the billed usage exactly. This does not impact your charges,
BROADBAND
Location 1 EXAMPLE WAY
Username 3Yxx000000AbCdEFGHij
CHARGE TYPE BILLING PERIOD
Broadband 1Jul 2026 - 31 Jul 2026 $96.52
Subtotal $96.52
GST $14.48
cH Page 2of3
i Ld Fage cots
© ‘OTHER CHARGES AND CREDITS
DATE DESCRIPTION AMOUNT GST TOTAL
09 Jul 26 eero device (Balance to be $5.00 - $5.00
charged=50.00)
09 Jul 26  eero device (Balance to be $5.00 - $5.00
charged=50.00)`;
