import test from 'node:test';
import assert from 'node:assert/strict';
import { canMove, LoginRequest, panelSpace, SignupRequest, STATUSES } from '../src/index.ts';

test('the journey runs start to finish with the right people', () => {
  const path = [['ESTIMATED', 'PHOTOS_SENT', 'CUSTOMER'], ['PHOTOS_SENT', 'VISIT_BOOKED', 'OPERATIONS'], ['VISIT_BOOKED', 'VISIT_DONE', 'ENGINEER'],
    ['VISIT_DONE', 'PLAN_SENT', 'OPERATIONS'], ['PLAN_SENT', 'ACCEPTED', 'CUSTOMER'], ['ACCEPTED', 'PAID', 'SYSTEM'], ['PAID', 'INSTALLING', 'ENGINEER'], ['INSTALLING', 'LIVE', 'ENGINEER']] as const;
  for (const [from, to, by] of path) assert.ok(canMove(from, to, by), `${from} to ${to}`);
});

test('nobody can mark a payment, and customers cannot skip ahead', () => {
  assert.ok(!canMove('ACCEPTED', 'PAID', 'CUSTOMER') && !canMove('ACCEPTED', 'PAID', 'ADMIN'));
  for (const to of STATUSES) assert.ok(!canMove('VISIT_DONE', to, 'CUSTOMER') || to === 'CANCELLED');
  assert.ok(!canMove('INSTALLING', 'CANCELLED', 'CUSTOMER'));
});

test('input is cleaned, and roles cannot be chosen at sign-up', () => {
  assert.equal(LoginRequest.parse({ email: ' A@B.com ', password: 'x' }).email, 'a@b.com');
  assert.ok(!('role' in SignupRequest.shape));
  assert.equal(SignupRequest.shape.phone.parse('+91 98765 43210'), '9876543210');
});

test('the sample roof fits eight panels', () => assert.equal(panelSpace({ roofLengthM: 7.5, roofWidthM: 4.2, shade: 'None' }), 8));
