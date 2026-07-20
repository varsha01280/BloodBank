import React, { useState } from 'react';

// Each question: disqualify:true means answering "yes" makes the donor
// currently ineligible. minAge/minWeight are handled as separate numeric checks.
const QUESTIONS = [
  { id: 'recentDonation', text: 'Have you donated blood in the last 90 days?', disqualifyOn: true, reason: 'Donors must wait at least 90 days between donations.' },
  { id: 'onMedication', text: 'Are you currently taking antibiotics or medication for an infection?', disqualifyOn: true, reason: 'Active infections/medication can affect donation safety.' },
  { id: 'recentTattoo', text: 'Have you had a tattoo, piercing, or major dental work in the last 6 months?', disqualifyOn: true, reason: 'Recent tattoos/piercings carry a temporary deferral period.' },
  { id: 'chronicCondition', text: 'Do you have a chronic condition such as HIV, Hepatitis B/C, or heart disease?', disqualifyOn: true, reason: 'These conditions require medical clearance before donating.' },
  { id: 'recentSurgery', text: 'Have you had major surgery or been hospitalized in the last 6 months?', disqualifyOn: true, reason: 'Recent surgery/hospitalization needs a recovery period first.' },
  { id: 'pregnantOrNursing', text: 'Are you currently pregnant, or nursing within the last 6 weeks?', disqualifyOn: true, reason: 'Pregnancy and early postpartum require a deferral period.' },
  { id: 'feelingWell', text: 'Are you currently feeling healthy and well (no fever, cold, or flu)?', disqualifyOn: false, reason: 'You should be symptom-free to donate safely.' }
];

const EligibilityQuiz = ({ age, weight, onComplete, onBack }) => {
  const [answers, setAnswers] = useState({});
  const allAnswered = QUESTIONS.every(q => answers[q.id] !== undefined);

  const setAnswer = (id, value) => setAnswers(prev => ({ ...prev, [id]: value }));

  const handleSubmit = () => {
    const reasons = [];
    if (Number(age) < 18 || Number(age) > 65) reasons.push('Donors must be between 18 and 65 years old.');
    if (Number(weight) < 50) reasons.push('Donors must weigh at least 50 kg.');

    QUESTIONS.forEach(q => {
      const answer = answers[q.id];
      const failed = q.disqualifyOn ? answer === true : answer === false;
      if (failed) reasons.push(q.reason);
    });

    const passed = reasons.length === 0;
    onComplete({ answers, passed, reasons, completedAt: new Date().toISOString() });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div>
        <div style={{ fontFamily: 'var(--font-title)', fontSize: '1.3rem', fontWeight: 600, marginBottom: '0.25rem' }}>
          Quick Donor Eligibility Check
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          This is a self-screening questionnaire, not medical advice — final eligibility is always confirmed by hospital/blood-bank staff before any donation.
        </p>
      </div>

      {QUESTIONS.map((q, idx) => (
        <div key={q.id} style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '0.85rem' }}>
          <div style={{ fontSize: '0.88rem', fontWeight: 600, marginBottom: '0.5rem' }}>
            {idx + 1}. {q.text}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {[true, false].map(val => (
              <button
                key={String(val)}
                type="button"
                onClick={() => setAnswer(q.id, val)}
                style={{
                  flex: 1, padding: '0.5rem', borderRadius: 8, fontWeight: 600, fontSize: '0.85rem',
                  border: `1.5px solid ${answers[q.id] === val ? 'var(--primary)' : 'var(--border-color)'}`,
                  background: answers[q.id] === val ? 'var(--primary-light)' : '#fff',
                  color: answers[q.id] === val ? 'var(--primary)' : 'var(--text-main)'
                }}
              >
                {val ? 'Yes' : 'No'}
              </button>
            ))}
          </div>
        </div>
      ))}

      <div style={{ display: 'flex', gap: '0.5rem' }}>
        {onBack && <button type="button" className="btn-demo-action" onClick={onBack} style={{ color: 'var(--text-main)' }}>Back</button>}
        <button
          type="button"
          className="btn-submit-emergency"
          disabled={!allAnswered}
          onClick={handleSubmit}
          style={{ flex: 1, opacity: allAnswered ? 1 : 0.5 }}
        >
          {allAnswered ? 'Continue' : `Answer all ${QUESTIONS.length} questions`}
        </button>
      </div>
    </div>
  );
};

export default EligibilityQuiz;
