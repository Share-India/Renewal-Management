import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';

@Component({
  selector: 'app-policy-actions-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="modal-overlay" *ngIf="show" (click)="close()">
      <div class="custom-modal-content renewal-modal"
           style="max-width: 1140px; width: 95vw; max-height: 90vh; background: #ffffff !important; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.35);"
           (click)="$event.stopPropagation()">

        <!-- Header -->
        <div class="modal-header d-flex justify-content-between align-items-center py-3 px-4 border-bottom bg-light">
          <div class="d-flex align-items-center gap-2">
            <span class="badge bg-primary bg-opacity-10 text-primary p-2 rounded-circle">
              <i class="bi bi-layers-fill fs-5"></i>
            </span>
            <div>
              <h4 class="mb-0 fw-bold text-dark">
                {{ selectedSection === 'Endorsement' ? 'Policy Endorsement' : 'Policy Actions' }}
              </h4>
              <small class="text-muted">
                <span *ngIf="modalStep === 'section'">Step 1: Choose Policy Action Category (Fresh, Renewal, or Endorsement)</span>
                <span *ngIf="modalStep === 'renewal-search'">Step 2: Search & Select Customer for Renewal</span>
                <span *ngIf="modalStep === 'endorsement-search'">Step 2: Search & Select Customer / Policy for Endorsement</span>
                <span *ngIf="modalStep === 'endorsement-form'">Step 3: Record Policy Endorsement & History</span>
                <span *ngIf="modalStep === 'type'">Step {{ selectedSection === 'Renewal' ? '3' : '2' }}: Choose Insurance Type</span>
                <span *ngIf="modalStep === 'form'">Step {{ selectedSection === 'Renewal' ? '4' : '3' }}: Fill Policy & Customer Details</span>
              </small>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-light border-0 rounded-circle d-flex align-items-center justify-content-center shadow-none"
                  style="width: 34px; height: 34px; cursor: pointer;" (click)="close()" title="Close">
            <i class="bi bi-x-lg fs-6 text-secondary"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="modal-body p-4 bg-white" style="overflow-y: auto; background-color: #ffffff !important; color: #1e293b;">

          <!-- STEP 1: CATEGORY SELECTION -->
          <div *ngIf="modalStep === 'section'">
            <div class="text-center mb-4">
              <h5 class="fw-bold text-dark mb-1">Select Policy Category</h5>
              <p class="text-muted small">Choose whether you want to create a Fresh policy, add a Renewal, or record an Endorsement</p>
            </div>

            <div class="row g-3 justify-content-center mb-3">
              <!-- Fresh -->
              <div class="col-md-4">
                <div class="card h-100 border text-center p-3 section-card shadow-sm cursor-pointer"
                     [class.border-primary]="selectedSection === 'Fresh'"
                     (click)="selectSection('Fresh')">
                  <div class="section-icon-wrapper bg-primary bg-opacity-10 text-primary mx-auto mb-3">
                    <i class="bi bi-file-earmark-plus-fill fs-2"></i>
                  </div>
                  <h5 class="fw-bold mb-1 text-dark">Fresh</h5>
                  <span class="badge bg-success bg-opacity-10 text-success mb-2">New Entry</span>
                  <p class="text-muted small mb-0">Policy not currently in the system. Create fresh customer and policy record.</p>
                </div>
              </div>

              <!-- Renewal -->
              <div class="col-md-4">
                <div class="card h-100 border text-center p-3 section-card shadow-sm cursor-pointer"
                     [class.border-success]="selectedSection === 'Renewal'"
                     (click)="selectSection('Renewal')">
                  <div class="section-icon-wrapper bg-success bg-opacity-10 text-success mx-auto mb-3">
                    <i class="bi bi-arrow-repeat fs-2"></i>
                  </div>
                  <h5 class="fw-bold mb-1 text-dark">Renewal</h5>
                  <span class="badge bg-primary bg-opacity-10 text-primary mb-2">Existing Customer</span>
                  <p class="text-muted small mb-0">Find existing customer by code, name, or policy #, view all policies, and add renewal.</p>
                </div>
              </div>

              <!-- Endorsement -->
              <div class="col-md-4">
                <div class="card h-100 border text-center p-3 section-card shadow-sm cursor-pointer"
                     [class.border-warning]="selectedSection === 'Endorsement'"
                     (click)="selectSection('Endorsement')">
                  <div class="section-icon-wrapper bg-warning bg-opacity-10 text-warning mx-auto mb-3">
                    <i class="bi bi-pencil-square fs-2"></i>
                  </div>
                  <h5 class="fw-bold mb-1 text-dark">Endorsement</h5>
                  <span class="badge bg-warning bg-opacity-10 text-dark mb-2">Policy Alteration</span>
                  <p class="text-muted small mb-0">Search policy or customer, update premium & amount with date, and track all endorsements.</p>
                </div>
              </div>
            </div>
          </div>

          <!-- STEP: ENDORSEMENT SEARCH & INDIVIDUAL POLICIES -->
          <div *ngIf="modalStep === 'endorsement-search'">
            <div *ngIf="!selectedEndorsementCustomer">
              <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 pb-2 border-bottom">
                <div class="d-flex align-items-center gap-3">
                  <div class="rounded-circle bg-warning bg-opacity-10 text-warning p-2 d-flex align-items-center justify-content-center" style="width: 44px; height: 44px;">
                    <i class="bi bi-pencil-square fs-4"></i>
                  </div>
                  <div>
                    <div class="d-flex align-items-center gap-2">
                      <h5 class="fw-bold text-dark mb-0">Find Policy / Customer for Endorsement</h5>
                      <span class="badge bg-warning-subtle text-dark border border-warning-subtle px-2 py-1 small fw-semibold">Step 2 of 3</span>
                    </div>
                    <p class="text-muted small mb-0 mt-1">Search by <strong>Policy Number</strong>, <strong>Customer Code</strong>, or <strong>Customer Name</strong></p>
                  </div>
                </div>
              </div>

              <div class="card border-0 p-4 mb-4 shadow-sm" style="background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border: 1.5px solid #fde68a !important; border-radius: 14px;">
                <div class="input-group input-group-lg shadow-sm rounded-3 overflow-hidden border bg-white">
                  <span class="input-group-text bg-white border-0 ps-3 pe-2 text-warning"><i class="bi bi-search fs-5"></i></span>
                  <input type="text" class="form-control border-0 py-3 ps-1" style="font-size: 0.98rem; box-shadow: none;"
                         placeholder="Type Policy Number, Customer Code, or Customer Name..."
                         [(ngModel)]="endorsementSearchQuery" (keyup.enter)="searchEndorsementCustomer()" autofocus>
                  <button class="btn btn-outline-light text-muted border-0 bg-white px-3" type="button" *ngIf="endorsementSearchQuery" (click)="clearEndorsementSearch()" title="Clear search">
                    <i class="bi bi-x-circle-fill"></i>
                  </button>
                  <button class="btn btn-warning text-dark px-4 fw-bold d-flex align-items-center gap-2 shadow-none" type="button" style="min-width: 130px; justify-content: center; border: none;"
                          (click)="searchEndorsementCustomer()" [disabled]="searchingEndorsementCustomers || !endorsementSearchQuery.trim()">
                    <span *ngIf="searchingEndorsementCustomers" class="spinner-border spinner-border-sm"></span>
                    <i *ngIf="!searchingEndorsementCustomers" class="bi bi-search"></i>
                    <span>{{ searchingEndorsementCustomers ? 'Searching...' : 'Search' }}</span>
                  </button>
                </div>
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3 pt-2 border-top border-warning border-opacity-25">
                  <div class="d-flex flex-wrap align-items-center gap-2">
                    <span class="text-muted small fw-semibold"><i class="bi bi-search text-warning me-1"></i>Search by:</span>
                    <span class="badge bg-white text-secondary border py-1 px-2 rounded-pill small">Policy Number</span>
                    <span class="badge bg-white text-secondary border py-1 px-2 rounded-pill small">Customer Code</span>
                    <span class="badge bg-white text-secondary border py-1 px-2 rounded-pill small">Customer Name</span>
                  </div>
                  <small class="text-muted"><i class="bi bi-clock-history text-warning me-1"></i> Click a customer to view all policies and record endorsements</small>
                </div>
              </div>

              <div *ngIf="searchingEndorsementCustomers" class="text-center py-5">
                <div class="spinner-border text-warning mb-2" role="status"></div>
                <div class="text-muted small">Searching customers & policies...</div>
              </div>

              <div *ngIf="hasSearchedEndorsementCustomer && !searchingEndorsementCustomers && endorsementSearchResults.length === 0" class="alert alert-warning border-0 shadow-sm text-center py-4 my-3 rounded-3">
                <i class="bi bi-exclamation-triangle-fill fs-3 text-warning d-block mb-2"></i>
                <h6 class="fw-bold mb-1">No Matching Customers or Policies Found</h6>
                <p class="text-muted small mb-0">No record found for "<strong>{{ endorsementSearchQuery }}</strong>".</p>
              </div>

              <div *ngIf="!searchingEndorsementCustomers && endorsementSearchResults.length > 0" class="mb-3">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <span class="small fw-bold text-dark text-uppercase"><i class="bi bi-people text-warning me-1"></i> Matching Customers ({{ endorsementSearchResults.length }})</span>
                  <span class="small text-muted">Click on a customer to view all individual policies</span>
                </div>
                <div class="list-group shadow-sm mb-3" style="max-height: 380px; overflow-y: auto; border-radius: 12px; border: 1px solid #e2e8f0;">
                  <button type="button" *ngFor="let cust of endorsementSearchResults"
                          class="list-group-item list-group-item-action d-flex justify-content-between align-items-center p-3 border-bottom"
                          (click)="selectCustomerForEndorsement(cust)">
                    <div class="d-flex align-items-center gap-3">
                      <div class="rounded-circle bg-warning bg-opacity-10 text-warning fw-bold d-flex align-items-center justify-content-center flex-shrink-0" style="width: 42px; height: 42px;">
                        {{ (cust.fullName || 'C')[0] | uppercase }}
                      </div>
                      <div>
                        <div class="d-flex align-items-center gap-2 mb-1 flex-wrap">
                          <span class="badge bg-dark text-white fw-bold px-2 py-1">{{ cust.customerCode }}</span>
                          <strong class="text-dark fs-6">{{ cust.fullName }}</strong>
                          <span *ngIf="getMatchedPolicyNumberForEndorsement(cust)" class="badge bg-warning text-dark px-2 py-1" style="font-size: 0.72rem;">
                            <i class="bi bi-check2-circle me-1"></i>Matched Policy: {{ getMatchedPolicyNumberForEndorsement(cust) }}
                          </span>
                        </div>
                        <div class="small text-muted d-flex flex-wrap gap-3">
                          <span *ngIf="cust.phone"><i class="bi bi-telephone text-secondary me-1"></i>{{ cust.phone }}</span>
                          <span *ngIf="cust.email"><i class="bi bi-envelope text-secondary me-1"></i>{{ cust.email }}</span>
                          <span *ngIf="cust.city"><i class="bi bi-geo-alt text-secondary me-1"></i>{{ cust.city }}<span *ngIf="cust.state">, {{ cust.state }}</span></span>
                        </div>
                      </div>
                    </div>
                    <div class="text-end flex-shrink-0 ms-3">
                      <span class="badge bg-warning bg-opacity-10 text-dark border border-warning px-3 py-2 fs-6 mb-1 d-inline-block fw-bold">
                        <i class="bi bi-shield-check text-warning me-1"></i>{{ cust.policyCount }} Policies
                      </span>
                      <div class="small fw-semibold mt-1" style="color: #b45309;">View Individual Policies <i class="bi bi-arrow-right ms-1"></i></div>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <!-- Selected Customer's Individual Policies -->
            <div *ngIf="selectedEndorsementCustomer">
              <div class="card border border-warning border-opacity-50 bg-warning bg-opacity-10 p-3 mb-3 shadow-sm rounded-3">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div>
                    <div class="d-flex align-items-center gap-2 mb-1">
                      <span class="badge bg-dark fs-6 fw-bold px-2 py-1">{{ selectedEndorsementCustomer.customerCode }}</span>
                      <h5 class="fw-bold mb-0 text-dark">{{ selectedEndorsementCustomer.fullName }}</h5>
                      <span class="badge bg-warning text-dark"><i class="bi bi-check-circle-fill me-1"></i> Selected</span>
                    </div>
                    <div class="small text-muted d-flex flex-wrap gap-3">
                      <span *ngIf="selectedEndorsementCustomer.phone"><i class="bi bi-telephone me-1"></i>{{ selectedEndorsementCustomer.phone }}</span>
                      <span *ngIf="selectedEndorsementCustomer.email"><i class="bi bi-envelope me-1"></i>{{ selectedEndorsementCustomer.email }}</span>
                      <span *ngIf="selectedEndorsementCustomer.city"><i class="bi bi-geo-alt me-1"></i>{{ selectedEndorsementCustomer.city }}<span *ngIf="selectedEndorsementCustomer.state">, {{ selectedEndorsementCustomer.state }}</span></span>
                    </div>
                  </div>
                  <button class="btn btn-outline-secondary btn-sm bg-white" (click)="selectedEndorsementCustomer = null; endorsementPolicyFilterTerm = ''">
                    <i class="bi bi-arrow-left me-1"></i> Pick Another Customer
                  </button>
                </div>
              </div>

              <div class="card border shadow-sm rounded-3 mb-3">
                <div class="card-header bg-white d-flex flex-wrap justify-content-between align-items-center py-2 px-3 border-bottom gap-2">
                  <div class="d-flex align-items-center gap-2">
                    <h6 class="mb-0 fw-bold text-dark"><i class="bi bi-collection-fill text-warning me-2"></i>Individual Policies for {{ selectedEndorsementCustomer.fullName }}</h6>
                    <span class="badge bg-warning text-dark rounded-pill fs-6 px-2 py-1">{{ selectedEndorsementCustomer.policies?.length || 0 }} Total Policies</span>
                  </div>
                  <div class="input-group input-group-sm" style="width: 240px;">
                    <span class="input-group-text bg-light border-end-0"><i class="bi bi-filter"></i></span>
                    <input type="text" class="form-control border-start-0" placeholder="Filter policies..." [(ngModel)]="endorsementPolicyFilterTerm">
                  </div>
                </div>
                <div class="card-body p-0">
                  <div class="table-responsive" style="max-height: 420px; overflow-y: auto;">
                    <table class="table table-hover table-sm align-middle mb-0" style="font-size: 0.8rem; width: 100%;">
                      <thead class="table-light sticky-top shadow-sm" style="z-index: 2;">
                        <tr class="text-secondary small fw-bold">
                          <th class="ps-2 text-nowrap" style="width: 32px;">#</th>
                          <th class="text-nowrap">Policy No.</th>
                          <th class="text-nowrap">Type</th>
                          <th class="text-nowrap">Insurer</th>
                          <th class="text-nowrap">Product</th>
                          <th class="text-nowrap">Expiry</th>
                          <th class="text-nowrap">Premium</th>
                          <th class="text-nowrap">Amount</th>
                          <th class="text-nowrap">Status</th>
                          <th class="text-end pe-2 text-nowrap">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr *ngFor="let p of filteredEndorsementCustomerPolicies; let idx = index"
                            [class.table-warning]="isEndorsementQueryMatchPolicy(p)"
                            class="cursor-pointer"
                            (click)="selectPolicyForEndorsement(p)">
                          <td class="ps-2 text-muted text-nowrap">{{ idx + 1 }}</td>
                          <td class="fw-bold text-dark text-nowrap" style="max-width: 175px;" [title]="p.policyNumber || ''">
                            <span class="d-inline-block text-truncate align-middle" style="max-width: 145px;">{{ p.policyNumber }}</span>
                            <span *ngIf="isEndorsementQueryMatchPolicy(p)" class="badge bg-warning text-dark ms-1" style="font-size: 0.62rem;">MATCH</span>
                            <span *ngIf="p.endorsementCount > 0" class="badge bg-info-subtle text-info border border-info-subtle ms-1" style="font-size: 0.62rem;">{{ p.endorsementCount }} End.</span>
                          </td>
                          <td class="text-nowrap"><span class="badge bg-primary-subtle text-primary border border-primary-subtle">{{ p.type || '-' }}</span></td>
                          <td class="text-truncate fw-medium text-dark" style="max-width: 135px;" [title]="p.insuranceName || ''">{{ p.insuranceName || '-' }}</td>
                          <td class="text-truncate text-muted" style="max-width: 125px;" [title]="p.productName || ''">{{ p.productName || '-' }}</td>
                          <td class="text-nowrap">{{ formatEndorsementDate(p.expiryDate || p.policyEndDate) }}</td>
                          <td class="fw-semibold text-success text-nowrap">₹{{ (p.duePremium ?? 0) | number:'1.2-2' }}</td>
                          <td class="fw-semibold text-dark text-nowrap">₹{{ (p.amount ?? 0) | number:'1.2-2' }}</td>
                          <td class="text-nowrap">
                            <span class="badge" [ngClass]="p.status === 'EXPIRED' ? 'bg-danger' : (p.status === 'RENEWED' ? 'bg-success' : 'bg-info')">{{ p.status || 'ACTIVE' }}</span>
                          </td>
                          <td class="text-end pe-2 text-nowrap" (click)="$event.stopPropagation()">
                            <button class="btn btn-xs btn-warning text-dark py-0 px-2 fw-bold shadow-xs" (click)="selectPolicyForEndorsement(p)">
                              <i class="bi bi-pencil-square me-1"></i>Endorse
                            </button>
                          </td>
                        </tr>
                        <tr *ngIf="filteredEndorsementCustomerPolicies.length === 0">
                          <td colspan="10" class="text-center text-muted py-4">No policies found matching filter.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- STEP: ENDORSEMENT FORM & PREVIOUS ENDORSEMENTS -->
          <div *ngIf="modalStep === 'endorsement-form' && selectedEndorsementPolicy">
            <div *ngIf="endorsementSuccessMessage" class="alert alert-success border-0 shadow-sm d-flex justify-content-between align-items-center p-3 mb-3 rounded-3">
              <div class="d-flex align-items-center gap-3">
                <i class="bi bi-check-circle-fill fs-4 text-success"></i>
                <div>
                  <strong class="d-block text-dark">{{ endorsementSuccessMessage }}</strong>
                  <span class="small text-muted">Latest Premium & Amount have been updated across the entire system and logged in Policy History.</span>
                </div>
              </div>
              <button type="button" class="btn-close" (click)="endorsementSuccessMessage = ''"></button>
            </div>

            <div *ngIf="loadingEndorsements" class="text-center py-5">
              <div class="spinner-border text-warning mb-2" role="status"></div>
              <div class="text-muted small">Loading policy details and previous endorsements...</div>
            </div>

            <div *ngIf="!loadingEndorsements">
              <div class="card border shadow-sm rounded-3 mb-3 overflow-hidden">
                <div class="card-header bg-light py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div class="d-flex align-items-center gap-2 flex-wrap">
                    <span class="badge bg-dark px-2 py-1">{{ selectedEndorsementPolicy.customerCode || selectedEndorsementCustomer?.customerCode }}</span>
                    <strong class="text-dark">{{ selectedEndorsementCustomer?.fullName || ((selectedEndorsementPolicy.customer?.firstName || '') + ' ' + (selectedEndorsementPolicy.customer?.lastName || '')) }}</strong>
                    <span class="text-muted">|</span>
                    <span class="fw-bold text-primary">Policy #: {{ selectedEndorsementPolicy.policyNumber }}</span>
                    <span class="badge bg-primary-subtle text-primary border border-primary-subtle">{{ selectedEndorsementPolicy.type || '-' }}</span>
                  </div>
                  <span class="badge bg-secondary-subtle text-dark border">Expiry: {{ formatEndorsementDate(selectedEndorsementPolicy.policyEndDate || selectedEndorsementPolicy.expiryDate) }}</span>
                </div>
                <div class="card-body p-3">
                  <div class="row g-3">
                    <div class="col-md-4">
                      <div class="p-3 rounded-3 border bg-light h-100">
                        <div class="text-muted small fw-bold text-uppercase mb-1"><i class="bi bi-archive me-1"></i> Original Base (Before Endorsements)</div>
                        <div class="d-flex justify-content-between align-items-baseline mt-2"><span class="small text-muted">Base Premium:</span><strong class="text-dark">₹{{ endorsementBasePremium | number:'1.2-2' }}</strong></div>
                        <div class="d-flex justify-content-between align-items-baseline mt-1"><span class="small text-muted">Base Amount:</span><strong class="text-dark">₹{{ endorsementBaseAmount | number:'1.2-2' }}</strong></div>
                      </div>
                    </div>
                    <div class="col-md-4">
                      <div class="p-3 rounded-3 border border-success border-opacity-50 bg-success bg-opacity-10 h-100">
                        <div class="text-success small fw-bold text-uppercase mb-1"><i class="bi bi-check-circle-fill me-1"></i> Current Active (Live System)</div>
                        <div class="d-flex justify-content-between align-items-baseline mt-2"><span class="small text-muted">Current Premium:</span><strong class="text-success fs-6">₹{{ endorsementCurrentPremium | number:'1.2-2' }}</strong></div>
                        <div class="d-flex justify-content-between align-items-baseline mt-1"><span class="small text-muted">Current Amount:</span><strong class="text-dark fs-6">₹{{ endorsementCurrentAmount | number:'1.2-2' }}</strong></div>
                      </div>
                    </div>
                    <div class="col-md-4">
                      <div class="p-3 rounded-3 border border-warning border-opacity-50 bg-warning bg-opacity-10 h-100">
                        <div class="small fw-bold text-uppercase mb-1" style="color: #92400e;"><i class="bi bi-clock-history me-1"></i> Endorsement Summary</div>
                        <div class="d-flex justify-content-between align-items-baseline mt-2"><span class="small text-muted">Total Endorsements:</span><span class="badge bg-warning text-dark fs-6 px-2">{{ policyEndorsements.length }}</span></div>
                        <div class="d-flex justify-content-between align-items-baseline mt-1"><span class="small text-muted">Last Endorsed:</span><strong class="text-dark small">{{ policyEndorsements.length > 0 ? formatEndorsementDate(policyEndorsements[0].endorsementDate) : 'None yet' }}</strong></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="card border border-warning border-opacity-50 shadow-sm rounded-3 mb-3">
                <div class="card-header bg-warning bg-opacity-10 py-2 px-3 border-bottom d-flex justify-content-between align-items-center">
                  <h6 class="mb-0 fw-bold text-dark"><i class="bi bi-plus-circle-fill text-warning me-2"></i>Record New Endorsement (#{{ policyEndorsements.length + 1 }})</h6>
                  <small class="text-muted">Updating as: <strong class="text-dark">{{ currentUsername }}</strong></small>
                </div>
                <div class="card-body p-3">
                  <div class="row g-3 align-items-end">
                    <div class="col-md-3">
                      <label class="form-label small fw-bold text-dark mb-1">Endorsement Date <span class="text-danger">*</span></label>
                      <input type="date" class="form-control form-control-sm fw-semibold" [(ngModel)]="endorsementForm.endorsementDate">
                    </div>
                    <div class="col-md-3">
                      <label class="form-label small fw-bold text-dark mb-1">Updated Premium (₹) <span class="text-danger">*</span></label>
                      <input type="number" step="0.01" min="0" class="form-control form-control-sm fw-bold text-success" [(ngModel)]="endorsementForm.newPremium">
                      <small class="d-block mt-1" *ngIf="endorsementForm.newPremium !== null && endorsementForm.newPremium !== undefined">
                        <span *ngIf="getEndorsementDiff(endorsementForm.newPremium, endorsementCurrentPremium) > 0" class="text-success fw-semibold">+₹{{ getEndorsementDiff(endorsementForm.newPremium, endorsementCurrentPremium) | number:'1.2-2' }} vs current</span>
                        <span *ngIf="getEndorsementDiff(endorsementForm.newPremium, endorsementCurrentPremium) < 0" class="text-danger fw-semibold">-₹{{ (getEndorsementDiff(endorsementForm.newPremium, endorsementCurrentPremium) * -1) | number:'1.2-2' }} vs current</span>
                        <span *ngIf="getEndorsementDiff(endorsementForm.newPremium, endorsementCurrentPremium) === 0" class="text-muted">No change from current</span>
                      </small>
                    </div>
                    <div class="col-md-3">
                      <label class="form-label small fw-bold text-dark mb-1">Updated Amount (₹) <span class="text-danger">*</span></label>
                      <input type="number" step="0.01" min="0" class="form-control form-control-sm fw-bold text-dark" [(ngModel)]="endorsementForm.newAmount">
                      <small class="d-block mt-1" *ngIf="endorsementForm.newAmount !== null && endorsementForm.newAmount !== undefined">
                        <span *ngIf="getEndorsementDiff(endorsementForm.newAmount, endorsementCurrentAmount) > 0" class="text-success fw-semibold">+₹{{ getEndorsementDiff(endorsementForm.newAmount, endorsementCurrentAmount) | number:'1.2-2' }} vs current</span>
                        <span *ngIf="getEndorsementDiff(endorsementForm.newAmount, endorsementCurrentAmount) < 0" class="text-danger fw-semibold">-₹{{ (getEndorsementDiff(endorsementForm.newAmount, endorsementCurrentAmount) * -1) | number:'1.2-2' }} vs current</span>
                        <span *ngIf="getEndorsementDiff(endorsementForm.newAmount, endorsementCurrentAmount) === 0" class="text-muted">No change from current</span>
                      </small>
                    </div>
                    <div class="col-md-3">
                      <label class="form-label small fw-bold text-dark mb-1">Remarks / Reason</label>
                      <input type="text" class="form-control form-control-sm" [(ngModel)]="endorsementForm.remarks" placeholder="Optional note (e.g. add-on)">
                      <small class="d-block mt-1 text-muted">&nbsp;</small>
                    </div>
                  </div>
                  <div class="d-flex justify-content-end mt-3 pt-2 border-top">
                    <button type="button" class="btn btn-warning text-dark btn-sm px-4 fw-bold shadow-sm" (click)="submitEndorsement()" [disabled]="savingEndorsement">
                      <span *ngIf="savingEndorsement" class="spinner-border spinner-border-sm me-1"></span>
                      <i *ngIf="!savingEndorsement" class="bi bi-check-circle-fill me-1"></i>
                      {{ savingEndorsement ? 'Saving Endorsement...' : 'Save Endorsement' }}
                    </button>
                  </div>
                </div>
              </div>

              <div class="card border shadow-sm rounded-3">
                <div class="card-header bg-white py-2 px-3 border-bottom d-flex justify-content-between align-items-center">
                  <h6 class="mb-0 fw-bold text-dark"><i class="bi bi-list-ul text-warning me-2"></i>All Previous Endorsements</h6>
                  <span class="badge bg-secondary-subtle text-dark border">{{ policyEndorsements.length }} Record(s)</span>
                </div>
                <div class="card-body p-0">
                  <div class="table-responsive" style="max-height: 280px; overflow-y: auto;">
                    <table class="table table-sm table-hover align-middle mb-0" style="font-size: 0.84rem;">
                      <thead class="table-light sticky-top">
                        <tr class="text-secondary small fw-bold">
                          <th class="ps-3 text-nowrap">No.</th>
                          <th class="text-nowrap">Endorsement Date</th>
                          <th class="text-nowrap">Premium (Prev &rarr; Updated)</th>
                          <th class="text-nowrap">Amount (Prev &rarr; Updated)</th>
                          <th>Remarks</th>
                          <th class="pe-3 text-nowrap">Updated By & Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr *ngFor="let end of policyEndorsements; let i = index" [class.table-success]="i === 0 && endorsementSuccessMessage">
                          <td class="ps-3 fw-bold text-nowrap"><span class="badge bg-warning text-dark">#{{ policyEndorsements.length - i }}</span></td>
                          <td class="fw-semibold text-dark text-nowrap">{{ formatEndorsementDate(end.endorsementDate) }}</td>
                          <td class="text-nowrap">
                            <span class="text-muted small">₹{{ (end.previousPremium ?? 0) | number:'1.2-2' }}</span>
                            <i class="bi bi-arrow-right mx-1 text-muted small"></i>
                            <strong class="text-success">₹{{ (end.newPremium ?? 0) | number:'1.2-2' }}</strong>
                            <span *ngIf="getEndorsementDiff(end.newPremium, end.previousPremium) !== 0" class="badge ms-1"
                                  [ngClass]="getEndorsementDiff(end.newPremium, end.previousPremium) > 0 ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger'" style="font-size: 0.7rem;">
                              {{ getEndorsementDiff(end.newPremium, end.previousPremium) > 0 ? '+' : '' }}{{ getEndorsementDiff(end.newPremium, end.previousPremium) | number:'1.2-2' }}
                            </span>
                          </td>
                          <td class="text-nowrap">
                            <span class="text-muted small">₹{{ (end.previousAmount ?? 0) | number:'1.2-2' }}</span>
                            <i class="bi bi-arrow-right mx-1 text-muted small"></i>
                            <strong class="text-dark">₹{{ (end.newAmount ?? 0) | number:'1.2-2' }}</strong>
                            <span *ngIf="getEndorsementDiff(end.newAmount, end.previousAmount) !== 0" class="badge ms-1"
                                  [ngClass]="getEndorsementDiff(end.newAmount, end.previousAmount) > 0 ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger'" style="font-size: 0.7rem;">
                              {{ getEndorsementDiff(end.newAmount, end.previousAmount) > 0 ? '+' : '' }}{{ getEndorsementDiff(end.newAmount, end.previousAmount) | number:'1.2-2' }}
                            </span>
                          </td>
                          <td class="text-muted small">{{ end.remarks || '-' }}</td>
                          <td class="pe-3 text-nowrap">
                            <div class="fw-semibold text-dark small"><i class="bi bi-person-circle me-1 text-primary"></i>{{ end.createdBy }}</div>
                            <div class="text-muted" style="font-size: 0.72rem;">{{ end.createdAt | date:'dd-MM-yyyy, hh:mm a' }}</div>
                          </td>
                        </tr>
                        <tr class="table-light">
                          <td class="ps-3 fw-bold text-nowrap"><span class="badge bg-secondary">Base</span></td>
                          <td class="text-muted text-nowrap">{{ formatEndorsementDate(selectedEndorsementPolicy.policyStartDate) || 'Initial Policy' }}</td>
                          <td class="fw-semibold text-dark text-nowrap">₹{{ endorsementBasePremium | number:'1.2-2' }} <small class="text-muted">(Original Base)</small></td>
                          <td class="fw-semibold text-dark text-nowrap">₹{{ endorsementBaseAmount | number:'1.2-2' }} <small class="text-muted">(Original Base)</small></td>
                          <td class="text-muted small">Original policy base values</td>
                          <td class="pe-3 text-muted small">-</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- STEP: RENEWAL CUSTOMER SEARCH -->
          <div *ngIf="modalStep === 'renewal-search'">
            <div *ngIf="!selectedRenewalCustomer">
              <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 pb-2 border-bottom">
                <div class="d-flex align-items-center gap-3">
                  <div class="rounded-circle bg-primary bg-opacity-10 text-primary p-2 d-flex align-items-center justify-content-center" style="width: 44px; height: 44px;">
                    <i class="bi bi-arrow-repeat fs-4"></i>
                  </div>
                  <div>
                    <div class="d-flex align-items-center gap-2">
                      <h5 class="fw-bold text-dark mb-0">Find Customer for Renewal</h5>
                      <span class="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-1 small fw-semibold">Step 2 of 4</span>
                    </div>
                    <p class="text-muted small mb-0 mt-1">Search by <strong>Customer Code</strong>, <strong>Policy Number</strong>, or <strong>Customer Name</strong></p>
                  </div>
                </div>
              </div>

              <div class="card border-0 p-4 mb-4 shadow-sm" style="background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); border: 1.5px solid #e2e8f0 !important; border-radius: 14px;">
                <div class="input-group input-group-lg shadow-sm rounded-3 overflow-hidden border bg-white">
                  <span class="input-group-text bg-white border-0 ps-3 pe-2 text-primary"><i class="bi bi-search fs-5"></i></span>
                  <input type="text" class="form-control border-0 py-3 ps-1" style="font-size: 0.98rem; box-shadow: none;"
                         placeholder="Type Customer Code, Policy #, or Customer Name..."
                         [(ngModel)]="renewalSearchQuery" (keyup.enter)="searchRenewalCustomer()" autofocus>
                  <button class="btn btn-outline-light text-muted border-0 bg-white px-3" type="button" *ngIf="renewalSearchQuery" (click)="clearRenewalSearch()">
                    <i class="bi bi-x-circle-fill"></i>
                  </button>
                  <button class="btn btn-primary px-4 fw-bold d-flex align-items-center gap-2 shadow-none" type="button"
                          style="min-width: 130px; justify-content: center; background-color: #2563eb; border: none;"
                          (click)="searchRenewalCustomer()" [disabled]="searchingCustomers || !renewalSearchQuery.trim()">
                    <span *ngIf="searchingCustomers" class="spinner-border spinner-border-sm"></span>
                    <i *ngIf="!searchingCustomers" class="bi bi-search"></i>
                    <span>{{ searchingCustomers ? 'Searching...' : 'Search' }}</span>
                  </button>
                </div>
              </div>

              <div *ngIf="searchingCustomers" class="text-center py-5">
                <div class="spinner-border text-primary mb-2" role="status"></div>
                <div class="text-muted small">Searching customers & existing policies...</div>
              </div>

              <div *ngIf="hasSearchedCustomer && !searchingCustomers && renewalSearchResults.length === 0" class="alert alert-warning border-0 shadow-sm text-center py-4 my-3 rounded-3">
                <i class="bi bi-exclamation-triangle-fill fs-3 text-warning d-block mb-2"></i>
                <h6 class="fw-bold mb-1">No Customers Found</h6>
                <p class="text-muted small mb-3">No matching record found for "<strong>{{ renewalSearchQuery }}</strong>".</p>
                <button class="btn btn-sm btn-outline-primary" (click)="selectSection('Fresh')"><i class="bi bi-file-earmark-plus me-1"></i> Add as Fresh Policy</button>
              </div>

              <div *ngIf="!searchingCustomers && renewalSearchResults.length > 0" class="mb-3">
                <div class="list-group shadow-sm mb-3" style="max-height: 380px; overflow-y: auto; border-radius: 12px; border: 1px solid #e2e8f0;">
                  <button type="button" *ngFor="let cust of renewalSearchResults"
                          class="list-group-item list-group-item-action d-flex justify-content-between align-items-center p-3 border-bottom"
                          (click)="selectCustomerForRenewal(cust)">
                    <div class="d-flex align-items-center gap-3">
                      <div class="rounded-circle bg-primary bg-opacity-10 text-primary fw-bold d-flex align-items-center justify-content-center flex-shrink-0" style="width: 42px; height: 42px;">
                        {{ (cust.fullName || 'C')[0] | uppercase }}
                      </div>
                      <div>
                        <div class="d-flex align-items-center gap-2 mb-1">
                          <span class="badge bg-dark text-white fw-bold px-2 py-1">{{ cust.customerCode }}</span>
                          <strong class="text-dark fs-6">{{ cust.fullName }}</strong>
                        </div>
                        <div class="small text-muted d-flex flex-wrap gap-3">
                          <span *ngIf="cust.phone"><i class="bi bi-telephone text-secondary me-1"></i>{{ cust.phone }}</span>
                          <span *ngIf="cust.email"><i class="bi bi-envelope text-secondary me-1"></i>{{ cust.email }}</span>
                          <span *ngIf="cust.city"><i class="bi bi-geo-alt text-secondary me-1"></i>{{ cust.city }}</span>
                        </div>
                      </div>
                    </div>
                    <div class="text-end flex-shrink-0 ms-3">
                      <span class="badge bg-primary bg-opacity-10 text-primary border border-primary-subtle px-3 py-2 fs-6 fw-bold">{{ cust.policyCount }} Policies</span>
                      <div class="small text-primary fw-semibold mt-1">Select & View Policies <i class="bi bi-arrow-right ms-1"></i></div>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <div *ngIf="selectedRenewalCustomer">
              <div *ngIf="renewalSuccessMessage" class="alert alert-success border-0 shadow-sm d-flex justify-content-between align-items-center p-3 mb-3 rounded-3">
                <div class="d-flex align-items-center gap-3">
                  <i class="bi bi-check-circle-fill fs-3 text-success"></i>
                  <div><strong class="d-block text-dark">{{ renewalSuccessMessage }}</strong></div>
                </div>
                <button type="button" class="btn-close" (click)="renewalSuccessMessage = ''"></button>
              </div>

              <div class="card border border-primary border-opacity-25 bg-primary bg-opacity-10 p-3 mb-3 shadow-sm rounded-3">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div>
                    <div class="d-flex align-items-center gap-2 mb-1">
                      <span class="badge bg-dark fs-6 fw-bold px-2 py-1">{{ selectedRenewalCustomer.customerCode }}</span>
                      <h5 class="fw-bold mb-0 text-dark">{{ selectedRenewalCustomer.fullName }}</h5>
                      <span class="badge bg-success"><i class="bi bi-check-circle-fill me-1"></i> Selected</span>
                    </div>
                    <div class="small text-muted d-flex flex-wrap gap-3">
                      <span *ngIf="selectedRenewalCustomer.phone"><i class="bi bi-telephone me-1"></i>{{ selectedRenewalCustomer.phone }}</span>
                      <span *ngIf="selectedRenewalCustomer.email"><i class="bi bi-envelope me-1"></i>{{ selectedRenewalCustomer.email }}</span>
                    </div>
                  </div>
                  <button class="btn btn-outline-secondary btn-sm bg-white" (click)="selectedRenewalCustomer = null; renewalSuccessMessage = ''">
                    <i class="bi bi-arrow-left me-1"></i> Pick Another Customer
                  </button>
                </div>
              </div>

              <div class="card border shadow-sm rounded-3 mb-3">
                <div class="card-header bg-white d-flex flex-wrap justify-content-between align-items-center py-2 px-3 border-bottom gap-2">
                  <div class="d-flex align-items-center gap-2">
                    <h6 class="mb-0 fw-bold text-dark"><i class="bi bi-collection-fill text-primary me-2"></i>Existing Policies for {{ selectedRenewalCustomer.fullName }}</h6>
                    <span class="badge bg-primary rounded-pill fs-6 px-2 py-1">{{ selectedRenewalCustomer.policies?.length || 0 }} Total Policies</span>
                  </div>
                  <div class="d-flex align-items-center gap-2">
                    <div class="input-group input-group-sm" style="width: 220px;">
                      <span class="input-group-text bg-light border-end-0"><i class="bi bi-filter"></i></span>
                      <input type="text" class="form-control border-start-0" placeholder="Filter policies..." [(ngModel)]="customerPolicySearchTerm">
                    </div>
                    <button class="btn btn-primary btn-sm fw-bold shadow-sm text-nowrap" (click)="proceedToRenewalType()">
                      <i class="bi bi-plus-circle me-1"></i> Add Renewal Policy
                    </button>
                  </div>
                </div>
                <div class="card-body p-0">
                  <div class="table-responsive" style="max-height: 400px; overflow-y: auto;">
                    <table class="table table-hover table-sm align-middle mb-0" style="font-size: 0.82rem;">
                      <thead class="table-light sticky-top">
                        <tr class="text-secondary small fw-bold">
                          <th class="ps-2">#</th>
                          <th>Policy No.</th>
                          <th>Type</th>
                          <th>Insurer</th>
                          <th>Product</th>
                          <th>Expiry</th>
                          <th>Premium</th>
                          <th>Status</th>
                          <th class="text-end pe-2">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr *ngFor="let p of filteredCustomerPolicies; let idx = index" [class.table-success]="p.isNewRecord">
                          <td class="ps-2 text-muted">{{ idx + 1 }}</td>
                          <td class="fw-bold text-dark text-nowrap">{{ p.policyNumber }}</td>
                          <td class="text-nowrap"><span class="badge bg-primary-subtle text-primary">{{ p.type || '-' }}</span></td>
                          <td class="text-truncate" style="max-width: 140px;" [title]="p.insuranceName || ''">{{ p.insuranceName || '-' }}</td>
                          <td class="text-truncate text-muted" style="max-width: 140px;" [title]="p.productName || ''">{{ p.productName || '-' }}</td>
                          <td class="text-nowrap">{{ formatEndorsementDate(p.expiryDate || p.policyEndDate) }}</td>
                          <td class="fw-semibold text-nowrap">₹{{ (p.duePremium || p.amount || 0) | number:'1.2-2' }}</td>
                          <td class="text-nowrap"><span class="badge" [ngClass]="p.status === 'EXPIRED' ? 'bg-danger' : (p.status === 'RENEWED' ? 'bg-success' : 'bg-info')">{{ p.status || 'ACTIVE' }}</span></td>
                          <td class="text-end pe-2 text-nowrap">
                            <button class="btn btn-xs btn-outline-primary py-0 px-2 fw-semibold" (click)="renewSpecificPolicy(p)"><i class="bi bi-arrow-repeat me-1"></i>Renew</button>
                          </td>
                        </tr>
                        <tr *ngIf="filteredCustomerPolicies.length === 0">
                          <td colspan="9" class="text-center text-muted py-4">No policies found.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- STEP: INSURANCE TYPE SELECTION -->
          <div *ngIf="modalStep === 'type'">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <div>
                <h5 class="fw-bold text-dark mb-1">Select Insurance Type</h5>
                <p class="text-muted small mb-0" *ngIf="selectedSection === 'Renewal' && selectedRenewalCustomer">
                  Renewing for: <strong>{{ selectedRenewalCustomer.fullName }}</strong> ({{ selectedRenewalCustomer.customerCode }})
                </p>
                <p class="text-muted small mb-0" *ngIf="selectedSection !== 'Renewal'">Choose insurance type to load the tailored field format</p>
              </div>
              <button class="btn btn-sm btn-outline-secondary" (click)="selectedSection === 'Renewal' ? (modalStep = 'renewal-search') : (modalStep = 'section')">
                <i class="bi bi-arrow-left me-1"></i> Back
              </button>
            </div>
            <div class="row g-3">
              <div class="col-md-4 col-sm-6" *ngFor="let t of insuranceTypes">
                <div class="card h-100 type-card p-3 border shadow-sm cursor-pointer" (click)="selectInsuranceType(t.key)">
                  <div class="d-flex align-items-center gap-3">
                    <div class="type-icon-box" [ngClass]="t.iconBg">
                      <i class="bi fs-4" [ngClass]="t.icon"></i>
                    </div>
                    <div>
                      <h6 class="fw-bold mb-0 text-dark">{{ t.label }}</h6>
                      <span class="text-muted" style="font-size: 0.75rem;">{{ t.sub }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- STEP: POLICY FORM (Fresh / Renewal) -->
          <div *ngIf="modalStep === 'form'">
            <div class="d-flex justify-content-between align-items-center bg-light p-2 px-3 rounded border mb-3">
              <div class="d-flex align-items-center gap-2">
                <span class="badge bg-primary px-2 py-1">{{ selectedSection || 'Fresh' }}</span>
                <i class="bi bi-chevron-right text-muted small"></i>
                <span class="badge bg-dark px-2 py-1">{{ selectedInsuranceType }}</span>
              </div>
              <div class="d-flex gap-2">
                <button class="btn btn-sm btn-outline-secondary py-1 px-2" (click)="modalStep = 'type'"><i class="bi bi-arrow-repeat me-1"></i> Change Type</button>
              </div>
            </div>

            <div class="row g-3">
              <div class="col-12"><h6 class="border-bottom pb-1 text-primary fw-bold"><i class="bi bi-person-fill me-1"></i> Customer Details</h6></div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold">Customer Code</label>
                <input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.customerCode"
                       [disabled]="selectedSection === 'Renewal'" [readonly]="selectedSection === 'Renewal'"
                       placeholder="Auto-generated (e.g. SIIBPL...)">
              </div>
              <div class="col-md-5">
                <label class="form-label small fw-semibold">Customer Name *</label>
                <input type="text" class="form-control form-control-sm" [(ngModel)]="customerFullName" (ngModelChange)="onCustomerNameChange($event)" placeholder="Enter full name">
              </div>
              <div class="col-md-3">
                <label class="form-label small fw-semibold">Gender</label>
                <select class="form-select form-select-sm" [(ngModel)]="renewalForm.customer.gender">
                  <option value="">Select Gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold">DOB</label>
                <input type="date" class="form-control form-control-sm" [(ngModel)]="renewalForm.customer.dob">
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold">Contact No</label>
                <input type="tel" class="form-control form-control-sm" [(ngModel)]="renewalForm.customer.phone" placeholder="Mobile / Phone number">
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold">Email ID</label>
                <input type="email" class="form-control form-control-sm" [(ngModel)]="renewalForm.customer.email" placeholder="customer@example.com">
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Address</label>
                <input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.customer.address" placeholder="Address">
              </div>
              <div class="col-md-2">
                <label class="form-label small fw-semibold">City</label>
                <input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.customer.city" placeholder="City">
              </div>
              <div class="col-md-2">
                <label class="form-label small fw-semibold">State</label>
                <input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.customer.state" placeholder="State">
              </div>
              <div class="col-md-2">
                <label class="form-label small fw-semibold">Pin Code</label>
                <input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.customer.pincode" placeholder="Pin Code">
              </div>

              <!-- Motor Asset Details if Motor -->
              <ng-container *ngIf="isMotorFormat()">
                <div class="col-12 mt-3"><h6 class="border-bottom pb-1 text-primary fw-bold"><i class="bi bi-car-front-fill me-1"></i> Vehicle Details</h6></div>
                <div class="col-md-3"><label class="form-label small fw-semibold">Car / Reg No</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.vehicleRegNo"></div>
                <div class="col-md-3"><label class="form-label small fw-semibold">Model Name</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.vehicleModel"></div>
                <div class="col-md-3"><label class="form-label small fw-semibold">Mfg Year</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.mfgYear"></div>
                <div class="col-md-3"><label class="form-label small fw-semibold">Vehicle Type</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.vehicleType"></div>
              </ng-container>

              <div class="col-12 mt-3"><h6 class="border-bottom pb-1 text-primary fw-bold"><i class="bi bi-file-earmark-text-fill me-1"></i> Policy Details</h6></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Policy No. *</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.policyNumber" placeholder="Enter policy number"></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Application no. / Cust ID</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.applicationNumber"></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Insurance Type *</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.type"></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Insurer Name *</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.insuranceName"></div>

              <div class="col-md-4"><label class="form-label small fw-semibold">Product Name</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.productName"></div>
              <div class="col-md-4"><label class="form-label small fw-semibold">Policy Issue Date</label><input type="date" class="form-control form-control-sm" [(ngModel)]="renewalForm.policyIssueDate"></div>
              <div class="col-md-2"><label class="form-label small fw-semibold">Start Date *</label><input type="date" class="form-control form-control-sm" [(ngModel)]="renewalForm.policyStartDate"></div>
              <div class="col-md-2"><label class="form-label small fw-semibold">Expiry Date *</label><input type="date" class="form-control form-control-sm" [(ngModel)]="renewalForm.policyEndDate"></div>

              <div class="col-md-4"><label class="form-label small fw-semibold">Sum Assured / Insured</label><input type="number" class="form-control form-control-sm" [(ngModel)]="renewalForm.sumInsured"></div>
              <div class="col-md-4"><label class="form-label small fw-semibold">Premium</label><input type="number" class="form-control form-control-sm" [(ngModel)]="renewalForm.duePremium"></div>
              <div class="col-md-4"><label class="form-label small fw-semibold">Amount *</label><input type="number" class="form-control form-control-sm" [(ngModel)]="renewalForm.amount"></div>

              <ng-container *ngIf="isMotorFormat()">
                <div class="col-md-4"><label class="form-label small fw-semibold">IDV</label><input type="number" class="form-control form-control-sm" [(ngModel)]="renewalForm.idv"></div>
                <div class="col-md-4"><label class="form-label small fw-semibold">OD Amt</label><input type="number" class="form-control form-control-sm" [(ngModel)]="renewalForm.odAmount"></div>
                <div class="col-md-4"><label class="form-label small fw-semibold">TP Amt</label><input type="number" class="form-control form-control-sm" [(ngModel)]="renewalForm.tpAmount"></div>
              </ng-container>

              <div class="col-12 mt-3"><h6 class="border-bottom pb-1 text-primary fw-bold"><i class="bi bi-people-fill me-1"></i> Branch & Team Details</h6></div>
              <div class="col-md-3">
                <label class="form-label small fw-semibold">Branch *</label>
                <select class="form-select form-select-sm" [(ngModel)]="renewalForm.branch">
                  <option value="">Select branch</option>
                  <option *ngFor="let b of availableBranches" [value]="b">{{ b }}</option>
                </select>
              </div>
              <div class="col-md-3"><label class="form-label small fw-semibold">RM Name</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.rmName"></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Associate Name</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.associateName"></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">POSP Name</label><input type="text" class="form-control form-control-sm" [(ngModel)]="renewalForm.pospName"></div>
            </div>
          </div>

        </div>

        <!-- Footer -->
        <div class="modal-footer py-2 px-4 bg-light border-top d-flex justify-content-between align-items-center">
          <div>
            <button class="btn btn-outline-secondary btn-sm" *ngIf="modalStep === 'renewal-search' && !selectedRenewalCustomer" (click)="modalStep = 'section'; selectedSection = null;">
              <i class="bi bi-arrow-left me-1"></i> Back to Categories
            </button>
            <button class="btn btn-outline-secondary btn-sm" *ngIf="modalStep === 'renewal-search' && selectedRenewalCustomer" (click)="selectedRenewalCustomer = null; renewalSuccessMessage = '';">
              <i class="bi bi-arrow-left me-1"></i> Back to Customer List
            </button>
            <button class="btn btn-outline-secondary btn-sm" *ngIf="modalStep === 'endorsement-search' && !selectedEndorsementCustomer" (click)="modalStep = 'section'; selectedSection = null;">
              <i class="bi bi-arrow-left me-1"></i> Back to Categories
            </button>
            <button class="btn btn-outline-secondary btn-sm" *ngIf="modalStep === 'endorsement-search' && selectedEndorsementCustomer" (click)="selectedEndorsementCustomer = null; endorsementPolicyFilterTerm = '';">
              <i class="bi bi-arrow-left me-1"></i> Back to Customer List
            </button>
            <button class="btn btn-outline-secondary btn-sm" *ngIf="modalStep === 'endorsement-form'" (click)="backToEndorsementCustomerPolicies()">
              <i class="bi bi-arrow-left me-1"></i> Back to Customer Policies
            </button>
            <button class="btn btn-outline-secondary btn-sm" *ngIf="modalStep === 'type'" (click)="selectedSection === 'Renewal' ? (modalStep = 'renewal-search') : (modalStep = 'section');">
              <i class="bi bi-arrow-left me-1"></i> Back
            </button>
            <button class="btn btn-outline-secondary btn-sm" *ngIf="modalStep === 'form'" (click)="selectedSection === 'Renewal' ? (modalStep = 'renewal-search') : (modalStep = 'type');">
              <i class="bi bi-arrow-left me-1"></i> Back
            </button>
          </div>
          <div class="d-flex gap-2">
            <button class="btn btn-secondary btn-sm" (click)="close()">
              {{ (renewalSuccessMessage || endorsementSuccessMessage) ? 'Done / Close' : 'Cancel' }}
            </button>
            <button class="btn btn-primary btn-sm px-3 shadow-sm" *ngIf="modalStep === 'renewal-search' && selectedRenewalCustomer" (click)="proceedToRenewalType()">
              <i class="bi bi-plus-circle me-1"></i> Add Renewal Policy
            </button>
            <button class="btn btn-primary btn-sm px-4 shadow-sm" *ngIf="modalStep === 'form'" (click)="submitPolicy()">
              <i class="bi bi-check-circle-fill me-1"></i> Create Policy
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .section-card {
      transition: all 0.25s ease;
      border-radius: 12px;
      background: #ffffff;
      border: 2px solid #e9ecef !important;
    }
    .section-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 10px 25px rgba(0,0,0,0.08) !important;
      border-color: #4f46e5 !important;
    }
    .section-icon-wrapper {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .type-card {
      transition: all 0.2s ease;
      border-radius: 10px;
      background: #ffffff;
      border: 1px solid #dee2e6;
    }
    .type-card:hover {
      transform: translateY(-2px);
      border-color: #0d6efd !important;
      box-shadow: 0 6px 18px rgba(13,110,253,0.12) !important;
    }
    .type-icon-box {
      width: 44px;
      height: 44px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .cursor-pointer { cursor: pointer; }
  `]
})
export class PolicyActionsModalComponent implements OnChanges {
  @Input() show: boolean = false;
  @Input() defaultBranch: string = '';
  @Input() availableBranches: string[] = [];
  @Output() closed = new EventEmitter<void>();
  @Output() policyUpdated = new EventEmitter<any>();

  modalStep: 'section' | 'renewal-search' | 'type' | 'form' | 'endorsement-search' | 'endorsement-form' = 'section';
  selectedSection: 'Fresh' | 'Renewal' | 'Endorsement' | null = null;
  selectedInsuranceType: string | null = null;

  // Fresh & Renewal state
  renewalSearchQuery: string = '';
  renewalSearchResults: any[] = [];
  searchingCustomers: boolean = false;
  hasSearchedCustomer: boolean = false;
  selectedRenewalCustomer: any = null;
  customerPolicySearchTerm: string = '';
  renewalSuccessMessage: string = '';
  customerFullName: string = '';
  renewalForm: any = { customer: {} };

  // Endorsement state
  endorsementSearchQuery: string = '';
  endorsementSearchResults: any[] = [];
  searchingEndorsementCustomers: boolean = false;
  hasSearchedEndorsementCustomer: boolean = false;
  selectedEndorsementCustomer: any = null;
  endorsementPolicyFilterTerm: string = '';
  selectedEndorsementPolicy: any = null;
  loadingEndorsements: boolean = false;
  savingEndorsement: boolean = false;
  endorsementBasePremium: number = 0;
  endorsementBaseAmount: number = 0;
  endorsementCurrentPremium: number = 0;
  endorsementCurrentAmount: number = 0;
  policyEndorsements: any[] = [];
  endorsementSuccessMessage: string = '';
  endorsementForm: { endorsementDate: string; newPremium: number | null; newAmount: number | null; remarks: string } = {
    endorsementDate: '',
    newPremium: null,
    newAmount: null,
    remarks: ''
  };

  insuranceTypes = [
    { key: 'Health', label: 'Health Insurance', sub: 'Standard Format', icon: 'bi-heart-pulse-fill', iconBg: 'bg-danger bg-opacity-10 text-danger' },
    { key: 'Life', label: 'Life Insurance', sub: 'Standard Format', icon: 'bi-shield-fill-check', iconBg: 'bg-primary bg-opacity-10 text-primary' },
    { key: 'GMC', label: 'GMC', sub: 'Group Medical Cover', icon: 'bi-people-fill', iconBg: 'bg-info bg-opacity-10 text-info' },
    { key: 'GPA', label: 'GPA', sub: 'Group Personal Accident', icon: 'bi-bandaid-fill', iconBg: 'bg-warning bg-opacity-10 text-warning' },
    { key: 'GTL', label: 'GTL', sub: 'Group Term Life', icon: 'bi-file-earmark-person-fill', iconBg: 'bg-secondary bg-opacity-10 text-secondary' },
    { key: 'Motor', label: 'Motor Insurance', sub: 'OD, TP, IDV, Vehicle Reg', icon: 'bi-car-front-fill', iconBg: 'bg-success bg-opacity-10 text-success' },
    { key: 'Commercial', label: 'Commercial (All Other)', sub: 'Commercial Format', icon: 'bi-building-fill', iconBg: 'bg-dark bg-opacity-10 text-dark' }
  ];

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private notificationService: NotificationService
  ) {}

  get currentUsername(): string {
    return this.authService.getCurrentUser()?.username || 'System';
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['show'] && this.show) {
      this.resetState();
      if (this.defaultBranch) {
        this.renewalForm.branch = this.defaultBranch;
      }
    }
  }

  close(): void {
    this.resetState();
    this.closed.emit();
  }

  resetState(): void {
    this.modalStep = 'section';
    this.selectedSection = null;
    this.selectedInsuranceType = null;
    this.renewalSearchQuery = '';
    this.renewalSearchResults = [];
    this.searchingCustomers = false;
    this.hasSearchedCustomer = false;
    this.selectedRenewalCustomer = null;
    this.customerPolicySearchTerm = '';
    this.renewalSuccessMessage = '';
    this.customerFullName = '';
    this.renewalForm = { customer: {} };
    this.clearEndorsementSearch();
    this.selectedEndorsementPolicy = null;
    this.policyEndorsements = [];
    this.endorsementSuccessMessage = '';
    this.loadingEndorsements = false;
    this.savingEndorsement = false;
    this.endorsementBasePremium = 0;
    this.endorsementBaseAmount = 0;
    this.endorsementCurrentPremium = 0;
    this.endorsementCurrentAmount = 0;
    this.endorsementForm = { endorsementDate: '', newPremium: null, newAmount: null, remarks: '' };
  }

  selectSection(section: 'Fresh' | 'Renewal' | 'Endorsement'): void {
    this.selectedSection = section;
    if (section === 'Fresh') {
      this.selectedRenewalCustomer = null;
      this.modalStep = 'type';
    } else if (section === 'Renewal') {
      this.selectedRenewalCustomer = null;
      this.renewalSearchQuery = '';
      this.renewalSearchResults = [];
      this.hasSearchedCustomer = false;
      this.modalStep = 'renewal-search';
    } else if (section === 'Endorsement') {
      this.clearEndorsementSearch();
      this.selectedEndorsementPolicy = null;
      this.policyEndorsements = [];
      this.endorsementSuccessMessage = '';
      this.modalStep = 'endorsement-search';
    }
  }

  // Renewal search
  get filteredCustomerPolicies(): any[] {
    if (!this.selectedRenewalCustomer?.policies) return [];
    const term = (this.customerPolicySearchTerm || '').toLowerCase().trim();
    if (!term) return this.selectedRenewalCustomer.policies;
    return this.selectedRenewalCustomer.policies.filter((p: any) =>
      (p.policyNumber && p.policyNumber.toLowerCase().includes(term)) ||
      (p.insuranceName && p.insuranceName.toLowerCase().includes(term)) ||
      (p.productName && p.productName.toLowerCase().includes(term)) ||
      (p.type && p.type.toLowerCase().includes(term))
    );
  }

  searchRenewalCustomer(): void {
    const q = (this.renewalSearchQuery || '').trim();
    if (!q) return;
    this.searchingCustomers = true;
    this.hasSearchedCustomer = false;
    this.apiService.searchCustomersForRenewal(q).subscribe({
      next: (results) => {
        this.searchingCustomers = false;
        this.hasSearchedCustomer = true;
        this.renewalSearchResults = results || [];
        if (this.renewalSearchResults.length === 1) {
          this.selectCustomerForRenewal(this.renewalSearchResults[0]);
        }
      },
      error: () => {
        this.searchingCustomers = false;
        this.hasSearchedCustomer = true;
      }
    });
  }

  clearRenewalSearch(): void {
    this.renewalSearchQuery = '';
    this.renewalSearchResults = [];
    this.hasSearchedCustomer = false;
    this.selectedRenewalCustomer = null;
  }

  selectCustomerForRenewal(cust: any): void {
    this.selectedRenewalCustomer = cust;
  }

  proceedToRenewalType(): void {
    if (!this.selectedRenewalCustomer) return;
    this.modalStep = 'type';
  }

  renewSpecificPolicy(policy: any): void {
    if (!this.selectedRenewalCustomer) return;
    const t = (policy.type || '').toLowerCase();
    let type = 'Health';
    if (t.includes('motor') || t.includes('vehicle') || t.includes('car')) type = 'Motor';
    else if (t.includes('commercial')) type = 'Commercial';
    else if (t.includes('life')) type = 'Life';
    else if (t.includes('gmc')) type = 'GMC';
    else if (t.includes('gpa')) type = 'GPA';
    else if (t.includes('gtl')) type = 'GTL';
    this.selectInsuranceType(type, policy);
  }

  selectInsuranceType(type: string, basePolicy: any = null): void {
    this.selectedInsuranceType = type;
    if (!this.renewalForm) this.renewalForm = { customer: {} };
    if (!this.renewalForm.customer) this.renewalForm.customer = {};
    this.renewalForm.type = type;
    this.renewalForm.businessType = this.selectedSection || 'Fresh';
    if (!this.renewalForm.branch && this.defaultBranch) {
      this.renewalForm.branch = this.defaultBranch;
    }

    if (this.selectedSection === 'Renewal' && this.selectedRenewalCustomer) {
      this.renewalForm.customer = {
        id: this.selectedRenewalCustomer.id,
        customerCode: this.selectedRenewalCustomer.customerCode,
        firstName: this.selectedRenewalCustomer.firstName,
        lastName: this.selectedRenewalCustomer.lastName,
        gender: this.selectedRenewalCustomer.gender,
        dob: this.selectedRenewalCustomer.dob,
        phone: this.selectedRenewalCustomer.phone,
        email: this.selectedRenewalCustomer.email,
        address: this.selectedRenewalCustomer.address,
        city: this.selectedRenewalCustomer.city,
        state: this.selectedRenewalCustomer.state,
        pincode: this.selectedRenewalCustomer.pincode,
        panNumber: this.selectedRenewalCustomer.panNumber,
        billingFrequency: this.selectedRenewalCustomer.billingFrequency
      };
      this.renewalForm.customerCode = this.selectedRenewalCustomer.customerCode;
      this.customerFullName = this.selectedRenewalCustomer.fullName;

      if (basePolicy) {
        this.renewalForm.previousPolicyNumber = basePolicy.policyNumber;
        this.renewalForm.applicationNumber = basePolicy.applicationNumber || '';
        this.renewalForm.insuranceName = basePolicy.insuranceName;
        this.renewalForm.productName = basePolicy.productName;
        this.renewalForm.amount = basePolicy.amount || basePolicy.duePremium;
        this.renewalForm.duePremium = basePolicy.duePremium || basePolicy.amount;
        this.renewalForm.sumInsured = basePolicy.sumInsured;
        this.renewalForm.branch = basePolicy.branch || this.defaultBranch || '';
        this.renewalForm.rmName = basePolicy.rmName;
        this.renewalForm.associateName = basePolicy.associateName;
        this.renewalForm.pospName = basePolicy.pospName;
        this.renewalForm.policyStartDate = basePolicy.expiryDate || basePolicy.policyEndDate;
        this.renewalForm.vehicleRegNo = basePolicy.vehicleRegNo;
        this.renewalForm.vehicleModel = basePolicy.vehicleModel;
        this.renewalForm.mfgYear = basePolicy.mfgYear;
        this.renewalForm.vehicleType = basePolicy.vehicleType;
        this.renewalForm.idv = basePolicy.idv;
        this.renewalForm.odAmount = basePolicy.odAmount;
        this.renewalForm.tpAmount = basePolicy.tpAmount;
      }
    }
    this.modalStep = 'form';
  }

  isMotorFormat(): boolean {
    return (this.selectedInsuranceType || '').toLowerCase().includes('motor');
  }

  onCustomerNameChange(name: string): void {
    this.customerFullName = name;
    if (!this.renewalForm.customer) this.renewalForm.customer = {};
    const trimmed = (name || '').trim();
    if (!trimmed) {
      this.renewalForm.customer.firstName = '';
      this.renewalForm.customer.lastName = '';
      return;
    }
    const parts = trimmed.split(/\s+/);
    this.renewalForm.customer.firstName = parts[0];
    this.renewalForm.customer.lastName = parts.slice(1).join(' ') || '.';
  }

  submitPolicy(): void {
    if (!this.renewalForm.customer) this.renewalForm.customer = {};
    if (this.customerFullName) this.onCustomerNameChange(this.customerFullName);

    if (this.selectedRenewalCustomer) {
      this.renewalForm.customer.id = this.selectedRenewalCustomer.id;
      this.renewalForm.customerCode = this.selectedRenewalCustomer.customerCode;
      this.renewalForm.customer.customerCode = this.selectedRenewalCustomer.customerCode;
      this.renewalForm.businessType = 'Renewal';
    }
    if (!this.renewalForm.amount && this.renewalForm.duePremium) this.renewalForm.amount = this.renewalForm.duePremium;
    else if (!this.renewalForm.duePremium && this.renewalForm.amount) this.renewalForm.duePremium = this.renewalForm.amount;
    if (!this.renewalForm.insuranceName) this.renewalForm.insuranceName = this.renewalForm.type || 'Insurance';

    if (!this.renewalForm.customer.firstName || !this.renewalForm.policyNumber || !this.renewalForm.type ||
        !this.renewalForm.branch || !this.renewalForm.policyStartDate || !this.renewalForm.policyEndDate) {
      this.notificationService.showErrorModal('Please fill mandatory fields: Customer Name, Policy Number, Policy Start Date, Expiry Date, and Branch.');
      return;
    }
    if (!this.renewalForm.customer.email) {
      const safeId = (this.renewalForm.policyNumber || Date.now().toString()).replace(/[^a-zA-Z0-9]/g, '');
      this.renewalForm.customer.email = `cust_${safeId}@insurance.local`;
    }

    this.renewalForm.expiryDate = this.renewalForm.policyEndDate;
    this.renewalForm.status = 'ACTIVE';
    this.renewalForm.businessType = this.selectedSection || 'Fresh';

    this.apiService.createPolicy(this.renewalForm).subscribe({
      next: (createdPolicy: any) => {
        this.policyUpdated.emit(createdPolicy);
        if (this.selectedSection === 'Renewal' && this.selectedRenewalCustomer) {
          createdPolicy.isNewRecord = true;
          this.selectedRenewalCustomer.policies = [createdPolicy, ...(this.selectedRenewalCustomer.policies || [])];
          this.selectedRenewalCustomer.policyCount = this.selectedRenewalCustomer.policies.length;
          this.renewalSuccessMessage = `Renewal Policy #${createdPolicy.policyNumber} added successfully!`;
          this.notificationService.showSuccessToast(this.renewalSuccessMessage);
          this.modalStep = 'renewal-search';
          this.renewalForm = { customer: {} };
          this.customerFullName = '';
          this.selectedInsuranceType = null;
        } else {
          this.notificationService.showSuccessToast('Policy created successfully!');
          this.close();
        }
      },
      error: (err) => this.notificationService.showErrorModal('Error creating policy: ' + (err.error?.message || err.message))
    });
  }

  // Endorsement workflow
  get filteredEndorsementCustomerPolicies(): any[] {
    if (!this.selectedEndorsementCustomer?.policies) return [];
    let list = [...this.selectedEndorsementCustomer.policies];
    if (this.endorsementPolicyFilterTerm?.trim()) {
      const term = this.endorsementPolicyFilterTerm.toLowerCase().trim();
      list = list.filter((p: any) =>
        (p.policyNumber && p.policyNumber.toLowerCase().includes(term)) ||
        (p.insuranceName && p.insuranceName.toLowerCase().includes(term)) ||
        (p.productName && p.productName.toLowerCase().includes(term)) ||
        (p.type && p.type.toLowerCase().includes(term)) ||
        (p.status && p.status.toLowerCase().includes(term))
      );
    }
    const q = (this.endorsementSearchQuery || '').trim().toLowerCase();
    if (q) {
      list.sort((a: any, b: any) => {
        const aMatch = a.policyNumber && a.policyNumber.toLowerCase().includes(q) ? 1 : 0;
        const bMatch = b.policyNumber && b.policyNumber.toLowerCase().includes(q) ? 1 : 0;
        return bMatch - aMatch;
      });
    }
    return list;
  }

  searchEndorsementCustomer(): void {
    const q = (this.endorsementSearchQuery || '').trim();
    if (!q) return;
    this.searchingEndorsementCustomers = true;
    this.hasSearchedEndorsementCustomer = false;
    this.selectedEndorsementCustomer = null;
    this.apiService.searchCustomersForRenewal(q).subscribe({
      next: (results) => {
        this.searchingEndorsementCustomers = false;
        this.hasSearchedEndorsementCustomer = true;
        this.endorsementSearchResults = results || [];
      },
      error: () => {
        this.searchingEndorsementCustomers = false;
        this.hasSearchedEndorsementCustomer = true;
      }
    });
  }

  clearEndorsementSearch(): void {
    this.endorsementSearchQuery = '';
    this.endorsementSearchResults = [];
    this.searchingEndorsementCustomers = false;
    this.hasSearchedEndorsementCustomer = false;
    this.selectedEndorsementCustomer = null;
    this.endorsementPolicyFilterTerm = '';
  }

  getMatchedPolicyNumberForEndorsement(cust: any): string {
    const q = (this.endorsementSearchQuery || '').trim().toLowerCase();
    if (!q || !cust?.policies) return '';
    const found = cust.policies.find((p: any) => p.policyNumber && p.policyNumber.toLowerCase().includes(q));
    return found ? found.policyNumber : '';
  }

  isEndorsementQueryMatchPolicy(policy: any): boolean {
    const q = (this.endorsementSearchQuery || '').trim().toLowerCase();
    if (!q || !policy?.policyNumber) return false;
    return policy.policyNumber.toLowerCase().includes(q);
  }

  selectCustomerForEndorsement(cust: any): void {
    this.selectedEndorsementCustomer = cust;
    this.endorsementPolicyFilterTerm = '';
  }

  selectPolicyForEndorsement(policy: any): void {
    if (!policy?.id) return;
    this.selectedEndorsementPolicy = policy;
    this.endorsementSuccessMessage = '';
    this.modalStep = 'endorsement-form';
    this.loadPolicyEndorsements(policy.id);
  }

  backToEndorsementCustomerPolicies(): void {
    this.selectedEndorsementPolicy = null;
    this.policyEndorsements = [];
    this.endorsementSuccessMessage = '';
    this.modalStep = 'endorsement-search';
  }

  getTodayIsoDate(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  formatEndorsementDate(val: any): string {
    if (!val) return '-';
    if (typeof val === 'string') {
      const clean = val.split('T')[0];
      const parts = clean.split('-');
      if (parts.length === 3 && parts[0].length === 4) {
        return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
      }
    }
    const dt = new Date(val);
    if (isNaN(dt.getTime())) return String(val);
    return `${String(dt.getDate()).padStart(2, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${dt.getFullYear()}`;
  }

  getEndorsementDiff(newVal: any, oldVal: any): number {
    const n = Number(newVal ?? 0);
    const o = Number(oldVal ?? 0);
    if (isNaN(n) || isNaN(o)) return 0;
    return Math.round((n - o) * 100) / 100;
  }

  loadPolicyEndorsements(policyId: number): void {
    this.loadingEndorsements = true;
    this.apiService.getPolicyEndorsements(policyId).subscribe({
      next: (res) => {
        this.loadingEndorsements = false;
        if (res?.policy) this.selectedEndorsementPolicy = res.policy;
        this.endorsementBasePremium = Number(res?.basePremium ?? 0);
        this.endorsementBaseAmount = Number(res?.baseAmount ?? 0);
        this.endorsementCurrentPremium = Number(res?.currentPremium ?? 0);
        this.endorsementCurrentAmount = Number(res?.currentAmount ?? 0);
        this.policyEndorsements = res?.endorsements || [];
        this.endorsementForm = {
          endorsementDate: this.getTodayIsoDate(),
          newPremium: this.endorsementCurrentPremium,
          newAmount: this.endorsementCurrentAmount,
          remarks: ''
        };
      },
      error: () => {
        this.loadingEndorsements = false;
        this.notificationService.showErrorModal('Failed to load endorsement history for this policy.');
      }
    });
  }

  submitEndorsement(): void {
    if (!this.selectedEndorsementPolicy?.id) return;
    if (!this.endorsementForm.endorsementDate) {
      this.notificationService.showErrorModal('Please select an Endorsement Date.');
      return;
    }
    const newPrem = Number(this.endorsementForm.newPremium);
    const newAmt = Number(this.endorsementForm.newAmount);
    if (this.endorsementForm.newPremium === null || isNaN(newPrem) || newPrem < 0) {
      this.notificationService.showErrorModal('Please enter a valid non-negative Updated Premium.');
      return;
    }
    if (this.endorsementForm.newAmount === null || isNaN(newAmt) || newAmt < 0) {
      this.notificationService.showErrorModal('Please enter a valid non-negative Updated Amount.');
      return;
    }
    const remarksTrimmed = (this.endorsementForm.remarks || '').trim();
    if (newPrem === this.endorsementCurrentPremium && newAmt === this.endorsementCurrentAmount && !remarksTrimmed) {
      this.notificationService.showErrorModal('Please update Premium or Amount (or enter remarks) before saving the endorsement.');
      return;
    }

    this.savingEndorsement = true;
    this.apiService.createPolicyEndorsement(this.selectedEndorsementPolicy.id, {
      endorsementDate: this.endorsementForm.endorsementDate,
      newPremium: newPrem,
      newAmount: newAmt,
      remarks: remarksTrimmed,
      username: this.currentUsername
    }).subscribe({
      next: (res) => {
        this.savingEndorsement = false;
        if (res?.policy) this.selectedEndorsementPolicy = res.policy;
        this.endorsementBasePremium = Number(res?.basePremium ?? 0);
        this.endorsementBaseAmount = Number(res?.baseAmount ?? 0);
        this.endorsementCurrentPremium = Number(res?.currentPremium ?? newPrem);
        this.endorsementCurrentAmount = Number(res?.currentAmount ?? newAmt);
        this.policyEndorsements = res?.endorsements || [];

        const pid = this.selectedEndorsementPolicy.id;
        const newEndCount = this.policyEndorsements.length;
        if (this.selectedEndorsementCustomer?.policies) {
          const pRow = this.selectedEndorsementCustomer.policies.find((p: any) => p.id === pid);
          if (pRow) {
            pRow.duePremium = this.endorsementCurrentPremium;
            pRow.amount = this.endorsementCurrentAmount;
            pRow.endorsementCount = newEndCount;
          }
        }
        this.endorsementForm = {
          endorsementDate: this.getTodayIsoDate(),
          newPremium: this.endorsementCurrentPremium,
          newAmount: this.endorsementCurrentAmount,
          remarks: ''
        };
        this.endorsementSuccessMessage = `Endorsement #${newEndCount} saved for Policy #${this.selectedEndorsementPolicy.policyNumber}!`;
        this.notificationService.showSuccessToast(`Endorsement #${newEndCount} recorded. Policy Premium & Amount updated across the system.`);
        this.policyUpdated.emit(this.selectedEndorsementPolicy);
      },
      error: (err) => {
        this.savingEndorsement = false;
        this.notificationService.showErrorModal(err?.error?.message || err?.message || 'Failed to save endorsement.');
      }
    });
  }
}
