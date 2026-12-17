# CBN regulation: the copy read word for word

| | |
|---|---|
| File | `Regulation on Instant Payment.pdf` (14 pages) |
| SHA-256 | `91facc19fb31259fa070a01fdc5c741aacd009f898e399f10862c03df871b364` |
| Published at | https://www.cbn.gov.ng/Out/2018/BPSD/Regulation%20on%20Instant%20Payment.pdf |
| Supplied | by the owner, 17 Dec 2026, who was asked to download it from the address above (the build environment cannot reach cbn.gov.ng). The hash check below lets anyone confirm it is the same file |
| Contents | Page 1: CBN circular BPS/DIR/GEN/CIR/05/011, 13 September 2018, signed by the Director, Banking and Payments System Department; effective date 2 October 2018. Then the *Regulation on Instant (Inter-Bank) Electronic Funds Transfer Services in Nigeria*, dated July 2018, watermarked APPROVED. |

To check that the copy here is the one on the CBN's site, download it and compare the hash:

```bash
curl -sL "https://www.cbn.gov.ng/Out/2018/BPSD/Regulation%20on%20Instant%20Payment.pdf" | sha256sum
```

## The words Debited quotes

Section 11.0, *Sanctions*, table (regulation page 12):

| S/No | Abuse | Monitoring Mechanism | Sanction |
|---|---|---|---|
| 1 | A failed NIP transaction not reversed into customer's account within 24 hours | Based on complaints of sender and/ or beneficiary. | N10,000.00 per item |
| 2 | Delayed application of inward NIP into beneficiary's accounts beyond 4 minutes. | Based on complaints of sender and/ or beneficiary. | N10,000.00 per item |

Below the table: "The sanctions above and any other prescribed in the Nigeria Bankers' Clearing System Rules or
any amendment thereto, shall apply."

Section 5.3, *Rights and responsibilities of receiving entity*, item 4 (page 7): "where it is impracticable for
the Receiving Entity to credit the customer's account within 60 seconds, due to security, system or other
considerations, the Receiving Entity shall notify the Sending Entity, beneficiary and/or the EFT service
provider(s) shall be notified of the issue with the assurance that pending credits will be applied as soon as
the issue is resolved but not exceeding 24 hours;"
