export const MOCK_ANALYSES = [
  {
    id: 'doc-employment-01',
    fileName: 'TechCorp_Senior_Engineer_Employment_Contract.pdf',
    fileType: 'application/pdf',
    uploadedAt: '2026-11-02T10:30:00.000Z',
    pageCount: 6,
    documentType: 'Employment Agreement',
    summary: 'A standard senior technology employment contract that contains several heavily employer-skewed, potentially unenforceable covenants under Indian jurisprudence. Key areas of concern include a blanket post-termination 24-month non-compete clause (void under Section 27, Indian Contract Act), asymmetric notice requirements, an excessive liquidated damages penalty of ₹25,00,000, and a sole employer-appointed sole arbitrator mechanism.',
    keyPoints: [
      '24-month nationwide non-compete covenant post-resignation is prima facie void ab initio under Section 27 of the Indian Contract Act, 1872.',
      'Unbalanced notice periods: Employee must serve 90 days or pay in lieu, whereas Employer reserves right to terminate with 14 days without cause.',
      'Liquidated damages clause of ₹25,00,000 for training recovery acts as an unlawful in terrorem penalty under Section 74.',
      'Sole arbitrator nominated unilaterally by TechCorp India contradicts Section 12(5) of the Arbitration & Conciliation Act 1996 (Perkins Eastman precedent).',
      'Broad IP assignment claims rights over personal open-source contributions created outside working hours without company resources.'
    ],
    riskScore: {
      total: 78,
      level: 'high',
      factors: [
        {
          label: 'Post-Employment Restraint of Trade',
          points: 30,
          reason: 'Clause 9 enforces a 2-year non-compete across India. Under Indian law (Sec 27), covenants restraining lawful trade post-employment are void.',
          clauseId: 'cl-emp-09'
        },
        {
          label: 'Disproportionate Liquidated Damages Penalty',
          points: 20,
          reason: 'Clause 12 levies a fixed ₹25 Lakhs penalty without proof of actual pecuniary loss, violating Section 74 principles (Kailash Nath Associates).',
          clauseId: 'cl-emp-12'
        },
        {
          label: 'Unilateral Arbitration Appointment',
          points: 15,
          reason: 'Employer reserves exclusive privilege to select the sole arbitrator, rendering the dispute resolution mechanism impermissible.',
          clauseId: 'cl-emp-14'
        },
        {
          label: 'Asymmetric Termination Rights',
          points: 13,
          reason: '14-day employer termination versus 90-day employee notice creates severe commercial inequity.',
          clauseId: 'cl-emp-07'
        }
      ]
    },
    clauses: [
      {
        id: 'cl-emp-03',
        category: 'Compensation & Benefits',
        title: 'Clause 3: Remuneration and Discretionary Deductions',
        page: 1,
        riskLevel: 'low',
        text: 'The Employee will receive an aggregate Cost-to-Company (CTC) of INR 32,00,000 per annum, payable in monthly installments subject to statutory TDS under Section 192 of the Income Tax Act, 1961 and Provident Fund deductions under the EPF Act, 1952.',
        explanation: 'Standard compensation clause adhering to statutory Indian tax deductions and employee provident fund obligations.',
        suggestion: 'No modifications required. Ensure ESOP grant vesting schedules are documented in an independent Annexure.'
      },
      {
        id: 'cl-emp-07',
        category: 'Termination',
        title: 'Clause 7: Notice Period and Termination Without Cause',
        page: 2,
        riskLevel: 'medium',
        text: 'The Company reserves the right to terminate this Employment Agreement at its absolute discretion by providing fourteen (14) calendar days written notice or basic salary in lieu thereof. The Employee may resign only by serving a mandatory ninety (90) calendar days written notice, with no option for buy-out unless sanctioned in writing by the Chief People Officer.',
        explanation: 'Substantially unequal termination terms. A 90-day employee obligation versus 14-day employer prerogative hampers candidate mobility.',
        suggestion: 'Propose bilateral parity: 60 days written notice for both parties, or include an explicit provision allowing the employee to pay salary in lieu of notice.'
      },
      {
        id: 'cl-emp-09',
        category: 'Non-compete',
        title: 'Clause 9: Restrictive Covenants and Post-Termination Non-Compete',
        page: 3,
        riskLevel: 'high',
        text: 'For a period of twenty-four (24) months following the cessation of employment for any reason whatsoever, the Employee shall not directly or indirectly engage in, advise, invest in, or provide services to any entity, startup, or enterprise operating in the financial technology, algorithmic trading, or payments domain anywhere within the territory of the Republic of India.',
        explanation: 'Flagrantly unenforceable. The Supreme Court of India in Niranjan Shankar Golikari and Percept D\'Mark held that negative covenants extending beyond the term of employment are completely void under Section 27 of the Indian Contract Act, 1872.',
        suggestion: 'Delete post-employment restriction entirely. Replace with a reasonable 6-month non-solicitation of clients and staff, accompanied by non-disclosure of trade secrets.'
      },
      {
        id: 'cl-emp-11',
        category: 'Intellectual Property',
        title: 'Clause 11: Assignment of Inventions and Works',
        page: 4,
        riskLevel: 'medium',
        text: 'The Employee assigns to the Company all worldwide right, title, and interest in and to any inventions, software, documentation, methodologies, and artistic works conceived or authored during the term of employment, whether or not developed during customary office hours, and whether or not using Company infrastructure.',
        explanation: 'Overreaches into personal projects, hobbies, and open-source contributions created completely outside business hours without utilizing company equipment.',
        suggestion: 'Add an express carve-out: "Excluding works developed entirely on Employee\'s personal time and hardware without utilizing proprietary Company confidential data or resources."'
      },
      {
        id: 'cl-emp-12',
        category: 'Liability & Indemnity',
        title: 'Clause 12: Training Cost Clawback & Liquidated Damages',
        page: 5,
        riskLevel: 'high',
        text: 'Should the Employee resign or be terminated for cause prior to completing thirty-six (36) continuous months of tenure, the Employee shall immediately remit to the Company liquidated damages of INR 25,00,000 (Twenty-Five Lakhs) representing specialized onboarding, hardware provisioning, and overseas training overheads.',
        explanation: 'Treated as an illegal penalty under Section 74 of the Indian Contract Act, 1872. Indian courts enforce training bonds only to the extent of actual, itemized expenses demonstrated with genuine receipts (Fertilizer Corporation of India precedent).',
        suggestion: 'Cap clawback strictly to documented, receipted external certification fees incurred in the preceding 6 months, depreciated on a pro-rata basis.'
      },
      {
        id: 'cl-emp-14',
        category: 'Dispute Resolution',
        title: 'Clause 14: Governing Law and Unilateral Arbitrator Appointment',
        page: 6,
        riskLevel: 'high',
        text: 'This Agreement shall be governed by the laws of India. Any dispute arising out of or in connection with this Agreement shall be referred to a sole arbitrator appointed exclusively by the Managing Director of TechCorp India. The seat and venue shall be Gurugram, Haryana.',
        explanation: 'Invalid appointment process under Section 12(5) read with the Seventh Schedule of the Arbitration and Conciliation Act, 1996. The Supreme Court in Perkins Eastman Architects DPC v. HSCC (India) Ltd. established that an interested party cannot unilaterally nominate the sole arbitrator.',
        suggestion: 'Modify to mutual consent appointment or institutional arbitration via the Delhi International Arbitration Centre (DIAC) / Mumbai Centre for International Arbitration (MCIA).'
      }
    ],
    missingClauses: [
      {
        name: 'Prevention of Sexual Harassment (POSH) Policy Reference',
        importance: 'Mandatory Statutory',
        whyItMatters: 'Indian employers must incorporate statutory adherence to the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013 and reference the Internal Complaints Committee (ICC).'
      },
      {
        name: 'Protection of Personal Data & DPDP Act 2023 Compliance',
        importance: 'Critical Modern Privacy',
        whyItMatters: 'Under the Digital Personal Data Protection Act, 2023, the employer must furnish explicit notice and obtain consent before processing biometric, financial, and background screening data.'
      },
      {
        name: 'Severability Clause',
        importance: 'Standard High',
        whyItMatters: 'Without a severability clause, should the 24-month non-compete be litigated and invalidated under Section 27, the whole contract may risk vulnerability in judicial interpretation.'
      },
      {
        name: 'Mutual Force Majeure & Epidemic Provision',
        importance: 'Operational',
        whyItMatters: 'Essential for defining leave policies, work-from-home protocols, or wage protections during government-mandated lockdowns or natural catastrophes.'
      }
    ],
    legalChallenges: [
      {
        title: 'Judicial Nullification of Post-Termination Non-Compete',
        description: 'If TechCorp seeks an injunction against the employee joining a competing fintech firm, Indian courts will almost certainly reject the interim plea at the threshold based on established Section 27 doctrine.',
        likelihood: 'Very High',
        impact: 'High',
        relatedClauseIds: ['cl-emp-09']
      },
      {
        title: 'Unenforceability of INR 25 Lakhs Penalty Bond',
        description: 'Unless TechCorp produces bank receipts and verifiable invoices proving specific specialized overseas expenditure, labor courts will strike down the ₹25 Lakhs demand as in terrorem coercion.',
        likelihood: 'High',
        impact: 'Medium',
        relatedClauseIds: ['cl-emp-12']
      },
      {
        title: 'Defective Arbitration Clause Challenge under Section 11',
        description: 'The employee can bypass the MD\'s arbitrator nominee and petition the Punjab & Haryana High Court under Section 11(6) to appoint an independent judicial arbitrator.',
        likelihood: 'High',
        impact: 'Medium',
        relatedClauseIds: ['cl-emp-14']
      }
    ],
    indianLaw: [
      {
        act: 'Indian Contract Act, 1872',
        section: 'Section 27',
        issue: 'Agreements in restraint of profession, trade, or business',
        explanation: 'Every agreement by which anyone is restrained from exercising a lawful profession, trade or business of any kind, is to that extent void. Indian courts recognize virtually no post-termination exceptions outside goodwill sale.',
        relatedClauseIds: ['cl-emp-09'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      },
      {
        act: 'Indian Contract Act, 1872',
        section: 'Section 74',
        issue: 'Compensation for breach of contract where penalty stipulated for',
        explanation: 'Stipulating an arbitrary sum without demonstrating actual pecuniary loss is treated as a penalty. The aggrieved party is entitled only to reasonable compensation not exceeding the amount named.',
        relatedClauseIds: ['cl-emp-12'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      },
      {
        act: 'Arbitration and Conciliation Act, 1996',
        section: 'Section 12(5) & Seventh Schedule',
        issue: 'Ineligibility of interested parties to appoint sole arbitrator',
        explanation: 'Post-2015 amendments and Perkins Eastman doctrine prohibit a party with an interest in the outcome from unilaterally commanding the arbitral tribunal appointment.',
        relatedClauseIds: ['cl-emp-14'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      },
      {
        act: 'Information Technology Act, 2000',
        section: 'Section 43A & DPDP Act 2023',
        issue: 'Reasonable security practices and employee digital data',
        explanation: 'Processing employee emails, code repositories, and credentials requires compliance with notified cybersecurity benchmarks and data fiduciary safeguards.',
        relatedClauseIds: ['cl-emp-11'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      }
    ]
  },
  {
    id: 'doc-nda-02',
    fileName: 'Finflow_Mutual_Non_Disclosure_Agreement.pdf',
    fileType: 'application/pdf',
    uploadedAt: '2026-11-01T15:20:00.000Z',
    pageCount: 4,
    documentType: 'Non-Disclosure Agreement (NDA)',
    summary: 'A well-crafted, bilateral Mutual Non-Disclosure Agreement between two corporate entities exploring an API integration partnership. Terms are balanced, reciprocal, and commercially standard under Indian law. The 2-year confidentiality duration aligns with industry standards, standard carve-outs for compelled disclosure under Indian regulators (RBI/SEBI) are included, and dispute resolution is seated in Bengaluru.',
    keyPoints: [
      'Balanced reciprocal obligations for both Disclosing Party and Receiving Party.',
      'Industry-standard 24-month confidentiality obligation, with trade secrets protected indefinitely until public disclosure.',
      'Clear exclusions: Information already known, publicly available without breach, or independently developed.',
      'Statutory compliance carve-out: Notice requirement prior to disclosure required by RBI, SEBI, or court order.',
      'Dispute resolution through expedited DIAC arbitration seated in Bengaluru, Karnataka.'
    ],
    riskScore: {
      total: 24,
      level: 'low',
      factors: [
        {
          label: 'Ambiguity in Return vs Destruction of Cloud Backups',
          points: 12,
          reason: 'Clause 6 requires immediate destruction of data but lacks standard exemption for automated routine electronic backups.',
          clauseId: 'cl-nda-06'
        },
        {
          label: 'Uncapped Consequential Damages',
          points: 12,
          reason: 'Clause 8 provides for injunctive relief without an express mutual liability cap for indirect damages.',
          clauseId: 'cl-nda-08'
        }
      ]
    },
    clauses: [
      {
        id: 'cl-nda-02',
        category: 'Confidentiality',
        title: 'Clause 2: Definition of Confidential Information',
        page: 1,
        riskLevel: 'low',
        text: '"Confidential Information" means all non-public technical, operational, financial, and strategic information disclosed by either Party to the other, whether marked proprietary or reasonably understood to be confidential under the circumstances of disclosure.',
        explanation: 'Balanced definition protecting both technical architectures and commercial conversations without overly restrictive tagging requirements.',
        suggestion: 'Standard clause. Consider explicitly mentioning source code and API tokens.'
      },
      {
        id: 'cl-nda-04',
        category: 'Confidentiality',
        title: 'Clause 4: Standard Exclusions & Compelled Regulatory Disclosure',
        page: 2,
        riskLevel: 'low',
        text: 'The obligations of confidentiality shall not apply to information that: (a) is or becomes publicly known through no breach; (b) is received from a third party without duty of confidence; (c) is required to be disclosed under applicable Indian laws, RBI guidelines, or court summons, provided prompt notice is afforded.',
        explanation: 'Complies with Indian judicial standards allowing compliance with statutory regulators like the Reserve Bank of India (RBI) or SEBI.',
        suggestion: 'Ensure the notice window gives at least 5 business days for the disclosing party to seek a protective order.'
      },
      {
        id: 'cl-nda-06',
        category: 'Confidentiality',
        title: 'Clause 6: Return and Erasure of Confidential Data',
        page: 3,
        riskLevel: 'medium',
        text: 'Upon written demand or termination of discussions, the Receiving Party shall within seven (7) business days return or permanently delete all copies of Confidential Information, delivering an officer certificate verifying complete destruction across all servers and storage media.',
        explanation: 'Technically challenging for cloud infrastructure where automated immutable disaster recovery backups cannot be immediately purged.',
        suggestion: 'Add standard carve-out: "To the extent retained in routine, automated IT backup archives, such data shall remain subject to confidentiality until overwritten in the ordinary course."'
      },
      {
        id: 'cl-nda-08',
        category: 'Dispute Resolution',
        title: 'Clause 8: Equitable Remedies and Injunctive Relief',
        page: 3,
        riskLevel: 'low',
        text: 'The Parties acknowledge that monetary damages alone may not constitute an adequate remedy for breach. The Disclosing Party shall be entitled to seek temporary and permanent injunctive relief under Section 38 of the Specific Relief Act, 1963.',
        explanation: 'Consistent with Indian law principles where unauthorized leaks of source code or trade secrets cause irreparable injury.',
        suggestion: 'Balanced clause. No amendment needed.'
      },
      {
        id: 'cl-nda-10',
        category: 'Dispute Resolution',
        title: 'Clause 10: Arbitration & Governing Law',
        page: 4,
        riskLevel: 'low',
        text: 'This Agreement is governed by the laws of India. Any controversy shall be resolved through binding arbitration under the Rules of the Delhi International Arbitration Centre (DIAC). The seat of arbitration shall be New Delhi, and proceedings conducted in English.',
        explanation: 'Standard institutional arbitration framework minimizing procedural delays under the Arbitration and Conciliation Act, 1996.',
        suggestion: 'Confirm whether New Delhi is geographically convenient for both parties or consider Bengaluru.'
      }
    ],
    missingClauses: [
      {
        name: 'No Obligation to Transact / Non-Binding Intent',
        importance: 'Commercial Clarification',
        whyItMatters: 'Clarifies that sharing information does not create an implied obligation to enter into a commercial joint venture or supply agreement.'
      },
      {
        name: 'Non-Solicitation of Technical Talent',
        importance: 'Protective Standard',
        whyItMatters: 'Prevents either party from hiring key developers who were introduced solely during the confidential technical integration audit.'
      }
    ],
    legalChallenges: [
      {
        title: 'Enforceability of Irreversible Cloud Deletion Certificates',
        description: 'Affidavits swearing total destruction can become contentious if encrypted backup tapes retain copies during standard 30-day retention rotations.',
        likelihood: 'Low',
        impact: 'Low',
        relatedClauseIds: ['cl-nda-06']
      }
    ],
    indianLaw: [
      {
        act: 'Indian Contract Act, 1872',
        section: 'Section 10',
        issue: 'Valid consideration and bilateral consent',
        explanation: 'Mutual exchange of proprietary evaluation materials satisfies legal consideration requirements for an enforceable covenant.',
        relatedClauseIds: ['cl-nda-02', 'cl-nda-04'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      },
      {
        act: 'Specific Relief Act, 1963',
        section: 'Section 38',
        issue: 'Perpetual injunction to prevent breach of an obligation',
        explanation: 'Courts have statutory authority to grant interim and perpetual injunctions when the defendant invades or threatens to invade the plaintiff\'s right to property or confidentiality.',
        relatedClauseIds: ['cl-nda-08'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      },
      {
        act: 'Arbitration and Conciliation Act, 1996',
        section: 'Section 7',
        issue: 'Validity of written arbitration agreement',
        explanation: 'Clause 10 fulfills all parameters of a valid arbitration agreement in writing under Section 7.',
        relatedClauseIds: ['cl-nda-10'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      }
    ]
  },
  {
    id: 'doc-lease-03',
    fileName: 'Prestige_Tower_Commercial_Lease_Agreement.pdf',
    fileType: 'application/pdf',
    uploadedAt: '2026-10-28T14:15:00.000Z',
    pageCount: 8,
    documentType: 'Commercial Lease Agreement',
    summary: 'A heavily landlord-tilted commercial lease agreement for prime office premises in Koramangala, Bengaluru. The contract imposes a 36-month non-cancellable lock-in on the tenant with immediate forfeiture of a 6-month security deposit (₹48,00,000) for early exit, while granting the lessor unilateral termination rights. It also passes structural repairs onto the lessee and levies an aggressive 15% annual rent escalation.',
    keyPoints: [
      '36-month rigid lock-in period with full security deposit forfeiture (₹48,00,000) violates Section 73 (loss mitigation principles).',
      'Asymmetric termination: Landlord can terminate on 15 days notice for minor defaults, while Tenant is locked in for 3 full years.',
      'Steep rent escalation of 15% annually, exceeding standard commercial Bengaluru benchmarks (which average 5% every year or 15% every 3 years).',
      'Structural repair liability shifted to tenant, counter to Section 108 of the Transfer of Property Act, 1882.',
      'Unregistered lease risk: An unregistered lease exceeding 11 months cannot be admitted into evidence to prove leasehold tenure under Section 49 of the Registration Act, 1908.'
    ],
    riskScore: {
      total: 68,
      level: 'medium',
      factors: [
        {
          label: 'Unreasonable Lock-in & Deposit Forfeiture',
          points: 25,
          reason: 'Clause 5 forfeits INR 48,00,000 security deposit without requiring the lessor to mitigate damages by re-letting.',
          clauseId: 'cl-lse-05'
        },
        {
          label: 'Shifting of Structural Maintenance Burden',
          points: 18,
          reason: 'Clause 8 forces tenant to bear capital expenditures on facade, plumbing risers, and HVAC chiller units.',
          clauseId: 'cl-lse-08'
        },
        {
          label: 'Unilateral Eviction / Immediate Re-entry',
          points: 15,
          reason: 'Clause 12 allows landlord summary re-possession without court decree, conflicting with Specific Relief Act principles.',
          clauseId: 'cl-lse-12'
        },
        {
          label: 'Disproportionate Escalation & Operating Expenses',
          points: 10,
          reason: '15% compounding annual rental jump without audited CAM reconciliation mechanism.',
          clauseId: 'cl-lse-04'
        }
      ]
    },
    clauses: [
      {
        id: 'cl-lse-02',
        category: 'Payment',
        title: 'Clause 2: Monthly Rent, CAM Charges & GST',
        page: 1,
        riskLevel: 'low',
        text: 'The Tenant agrees to pay a monthly rent of INR 8,00,000 (Eight Lakhs) plus Common Area Maintenance (CAM) charges at INR 15 per square foot, payable in advance on or before the 5th day of each calendar month. GST at the prevailing 18% rate shall be remitted additionally.',
        explanation: 'Commercially clear pricing terms with appropriate Goods and Services Tax (GST) classification.',
        suggestion: 'Require landlord to furnish audited quarterly breakdown of CAM expenses before invoicing.'
      },
      {
        id: 'cl-lse-04',
        category: 'Payment',
        title: 'Clause 4: Annual Rental Escalation',
        page: 2,
        riskLevel: 'medium',
        text: 'The base monthly rent shall escalate at the rate of fifteen percent (15%) per annum compounded at the conclusion of each consecutive 12-month period from the Rent Commencement Date.',
        explanation: 'Aggressive escalation. In Tier-1 Indian commercial hubs, standard corporate leases escalate at 12–15% every three years (equivalent to ~4–5% annualized).',
        suggestion: 'Negotiate down to 5% annually, or alternatively 15% escalation every 3 years with rent-free fitout grace periods.'
      },
      {
        id: 'cl-lse-05',
        category: 'Termination',
        title: 'Clause 5: 36-Month Lock-in Period & Absolute Deposit Forfeiture',
        page: 3,
        riskLevel: 'high',
        text: 'Both Parties agree to a strict Lock-in Period of thirty-six (36) months. If the Tenant vacates, abandons, or purports to terminate this Lease prior to expiry of the Lock-in, the entire Interest-Free Refundable Security Deposit of INR 48,00,000 shall be permanently forfeited to the Landlord as liquidated pre-estimated damages, and Tenant shall remain liable for remaining lock-in rent.',
        explanation: 'Overly onerous and legally vulnerable under Section 73 & 74 of the Indian Contract Act. The Supreme Court in Kailash Nath Associates ruled that damages can only be claimed for proven loss, and the lessor must actively mitigate losses by attempting to find a replacement occupant.',
        suggestion: 'Restrict early exit penalty to maximum 3 months rent or actual vacancy duration until replacement tenant is secured.'
      },
      {
        id: 'cl-lse-08',
        category: 'Liability & Indemnity',
        title: 'Clause 8: Maintenance, Structural Repairs & Insurance',
        page: 4,
        riskLevel: 'high',
        text: 'The Lessee shall at its own cost and expense maintain the Demised Premises in good tenantable repair, including all civil repairs, structural beams, electrical conduits, exterior waterproofing, plumbing risers, and central air conditioning compressors.',
        explanation: 'In direct contravention of standard market practice and Section 108 of the Transfer of Property Act, 1882, where structural integrity and external masonry are the strict responsibility of the lessor.',
        suggestion: 'Amend so Tenant is responsible exclusively for internal interior fitouts and day-to-day routine upkeep, while Landlord covenants for structural repair.'
      },
      {
        id: 'cl-lse-12',
        category: 'Termination',
        title: 'Clause 12: Landlord\'s Right of Re-entry and Summary Eviction',
        page: 6,
        riskLevel: 'high',
        text: 'In the event of non-payment of rent for more than fifteen (15) days, the Landlord shall have the unconditional right to re-enter the Demised Premises, disconnect power and water supplies, change door locks, and dispose of Tenant inventory without instituting judicial proceedings.',
        explanation: 'Self-help eviction by disconnecting utilities or forcibly changing locks is illegal under Indian law. Even in lease defaults, lawful eviction requires statutory notice and due process under the Specific Relief Act, 1963.',
        suggestion: 'Delete summary eviction and utility disconnect clauses. Stipulate standard 30-day cure period followed by arbitration or legal adjudication.'
      },
      {
        id: 'cl-lse-15',
        category: 'Dispute Resolution',
        title: 'Clause 15: Jurisdiction and Stamp Duty Registration',
        page: 8,
        riskLevel: 'medium',
        text: 'This Agreement shall be executed in Bangalore. The costs of stamp duty and registration under the Karnataka Stamp Act, 1957 shall be borne solely by the Tenant. Courts at Bengaluru alone shall have exclusive jurisdiction.',
        explanation: 'Customarily, stamp duty and registration charges in Karnataka are shared 50:50 between lessor and lessee.',
        suggestion: 'Amend to 50:50 cost sharing. Ensure document is compulsorily registered under Section 17 of the Registration Act, 1908 to avoid future admissibility issues.'
      }
    ],
    missingClauses: [
      {
        name: 'Force Majeure, Rent Abatement & Pandemic Clause',
        importance: 'Critical Commercial',
        whyItMatters: 'Protects the tenant from having to pay full commercial rent during governmental shutdown orders, building sealings, or unoccupiable flood conditions.'
      },
      {
        name: 'Landlord Title Warranty & Indemnity',
        importance: 'High Legal Protection',
        whyItMatters: 'Guarantees the lessor has unencumbered title, free of mortgage encumbrances or municipal demolition notices, and will indemnify the tenant against third-party claims.'
      },
      {
        name: 'Clear Security Deposit Refund Timeline with Bank Interest Penalty',
        importance: 'Financial Protection',
        whyItMatters: 'Ensures the landlord cannot withhold the ₹48 Lakhs deposit past 15 days from handover; mandates 18% interest on delayed refund.'
      }
    ],
    legalChallenges: [
      {
        title: 'Unenforceability of Extra-Judicial Utility Disconnection',
        description: 'Indian civil courts routinely grant immediate mandatory interim injunctions against landlords who cut water or power to compel rental recovery.',
        likelihood: 'Very High',
        impact: 'High',
        relatedClauseIds: ['cl-lse-12']
      },
      {
        title: 'Unregistered Lease Inadmissibility in Evidence',
        description: 'If executed on mere ₹100 or ₹500 stamp paper without formal sub-registrar registration, the 3-year term cannot be proved in court under Section 49 Registration Act.',
        likelihood: 'Medium',
        impact: 'Very High',
        relatedClauseIds: ['cl-lse-15']
      }
    ],
    indianLaw: [
      {
        act: 'Transfer of Property Act, 1882',
        section: 'Section 108',
        issue: 'Rights and liabilities of lessor and lessee',
        explanation: 'Lessor is bound to disclose latent defects and keep the structural property in habitable condition. Forcing structural liabilities onto the tenant contradicts statutory presumptions.',
        relatedClauseIds: ['cl-lse-08'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      },
      {
        act: 'Registration Act, 1908',
        section: 'Section 17(1)(d) & Section 49',
        issue: 'Compulsory registration of leases exceeding one year',
        explanation: 'Leases of immovable property from year to year or for any term exceeding one year must be compulsorily registered, failing which they cannot affect immovable property or be received as evidence of the transaction.',
        relatedClauseIds: ['cl-lse-15'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      },
      {
        act: 'Specific Relief Act, 1963',
        section: 'Section 6',
        issue: 'Suit by person dispossessed of immovable property',
        explanation: 'A person dispossessed without their consent of immovable property otherwise than in due course of law may recover possession notwithstanding any title that may be set up.',
        relatedClauseIds: ['cl-lse-12'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      },
      {
        act: 'Indian Contract Act, 1872',
        section: 'Section 73',
        issue: 'Compensation for loss or damage caused by breach of contract',
        explanation: 'The aggrieved party is obliged to adopt all reasonable measures of mitigating the loss consequent on the breach.',
        relatedClauseIds: ['cl-lse-05'],
        verifyNote: 'AI-generated reference. Confirm against the official bare act.'
      }
    ]
  }
];
