import { NotificationService } from '../../services/notification.service';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-user-management',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="user-mgmt-container">
      <div class="mgmt-card" [class.mgmt-card-wide]="activeTab === 'client-portal'">
        <div class="card-header pb-0 border-bottom-0 text-center">
          <h3><i class="bi bi-people-fill"></i> User Management</h3>
          <p class="text-muted mb-2">Create and manage staff &amp; client portal access</p>
          
          <div class="custom-switch-container mb-3 flex-wrap justify-content-center">
            <button class="switch-btn" [class.active]="activeTab === 'add-user'" (click)="activeTab = 'add-user'">
              <i class="bi bi-person-plus"></i> Add New User
            </button>
            <button class="switch-btn" [class.active]="activeTab === 'bulk-assign'" (click)="activeTab = 'bulk-assign'">
              <i class="bi bi-file-earmark-spreadsheet"></i> Bulk Assign Policies
            </button>
            <button class="switch-btn" [class.active]="activeTab === 'client-portal'" (click)="openClientPortalTab()">
              <i class="bi bi-globe2"></i> Client Portal Logins
            </button>
          </div>
        </div>
        
        <div class="card-body pt-4" *ngIf="activeTab === 'add-user'">
          <div class="form-grid">
            <div class="form-group">
              <label>Username</label>
              <div class="input-group">
                <span class="input-group-text"><i class="bi bi-person"></i></span>
                <input type="text" [(ngModel)]="newUser.username" class="form-control" placeholder="e.g. john.doe">
              </div>
            </div>

            <div class="form-group">
              <label>Email Address <span class="text-muted fw-normal small">(for automated pending-action alerts)</span></label>
              <div class="input-group">
                <span class="input-group-text"><i class="bi bi-envelope"></i></span>
                <input type="email" [(ngModel)]="newUser.email" class="form-control" placeholder="e.g. name@shareindia.co.in">
              </div>
            </div>
            
            <div class="form-group">
              <label>Password</label>
              <div class="input-group">
                <span class="input-group-text"><i class="bi bi-key"></i></span>
                <input type="password" [(ngModel)]="newUser.password" class="form-control" placeholder="••••••••">
              </div>
            </div>

            <div class="form-group">
              <label>Confirm Password</label>
              <div class="input-group">
                <span class="input-group-text"><i class="bi bi-key-fill"></i></span>
                <input type="password" [(ngModel)]="confirmPassword" class="form-control" placeholder="••••••••">
              </div>
            </div>
            
            <div class="form-group">
              <label>Role</label>
              <div class="input-group">
                <span class="input-group-text"><i class="bi bi-shield-lock"></i></span>
                <select [(ngModel)]="newUser.role" class="form-select" (change)="onRoleChange()">
                  <option value="RENEWER">Renewer (Agent)</option>
                  <option value="SERVICING">Policy Servicing</option>
                  <option value="MIS">MIS</option>
                  <option value="ADMIN">Administrator</option>
                  <option value="RM">Relationship Manager</option>
                    <option value="POSP">Point of Sales Person (POSP)</option>
                  <option value="CLAIMS_MANAGER">Claims Manager</option>
                  <option value="SALES_MANAGER">Sales Manager</option>
                  <option value="UNDERWRITING_MANAGER">Underwriting Manager</option>
                </select>
              </div>
            </div>

            <!-- Optional Branch Filter for Agents & RM -->
            <ng-container *ngIf="['RENEWER', 'SERVICING', 'MIS', 'RM', 'CLAIMS_MANAGER', 'UNDERWRITING_MANAGER'].includes(newUser.role)">
              <div class="form-group">
                <label>Assigned Branches</label>
                <div class="product-types-container border rounded p-2 mt-1" style="max-height: 200px; overflow-y: auto; border-color: #ced4da;">
                  <div class="form-check border-bottom pb-2 mb-2">
                    <input class="form-check-input" type="checkbox" id="selectAllBranches" 
                           [checked]="allBranchesSelected" (change)="toggleAllBranches($event)">
                    <label class="form-check-label fw-bold" for="selectAllBranches">
                      All Branches Globally
                    </label>
                  </div>
                  <div class="form-check" *ngFor="let b of availableBranches; let i = index">
                    <input class="form-check-input" type="checkbox" [id]="'branch_' + i" 
                           [checked]="selectedBranches.includes(b)" (change)="toggleBranch(b, $event)">
                    <label class="form-check-label" [for]="'branch_' + i">
                      {{ b }}
                    </label>
                  </div>
                </div>
              </div>
            </ng-container>

            <!-- Policy Type Selection for Claims Manager & Underwriting Manager -->
            <ng-container *ngIf="newUser.role === 'CLAIMS_MANAGER' || newUser.role === 'UNDERWRITING_MANAGER'">
              <div class="form-group mt-3">
                <label class="fw-semibold">Assigned Policy Types</label>
                <div class="product-types-container border rounded p-2 mt-1" style="max-height: 220px; overflow-y: auto; border-color: #ced4da; background: #fff;">
                  <div class="mb-2">
                    <input type="text" class="form-control form-control-sm" placeholder="Search policy types..." [(ngModel)]="productTypeSearchTerm" name="mgrProductTypeSearch">
                  </div>
                  <div class="form-check border-bottom pb-2 mb-2">
                    <input class="form-check-input" type="checkbox" id="selectAllMgrProducts" 
                           [checked]="allProductTypesSelected" (change)="toggleAllProductTypes($event)">
                    <label class="form-check-label fw-bold" for="selectAllMgrProducts">
                      All Policy Types
                    </label>
                  </div>
                  <div class="form-check" *ngFor="let type of filteredProductTypes; let i = index">
                    <input class="form-check-input" type="checkbox" [id]="'mgr_type_' + i" 
                           [checked]="selectedProductTypes.includes(type)" (change)="toggleProductType(type, $event)">
                    <label class="form-check-label" [for]="'mgr_type_' + i">
                      {{ type }}
                    </label>
                  </div>
                </div>
                <small class="text-muted d-block mt-1">
                  <i class="bi bi-info-circle"></i> Manager will only receive and see routed policies matching the selected policy types.
                </small>
              </div>
            </ng-container>

            <!-- RM Assignment Filter -->
            <ng-container *ngIf="newUser.role === 'RM'">
              <div class="form-group">
                <label>Assigned Relationship Manager (Select Branch First)</label>
                <div class="product-types-container border rounded p-2 mt-1" style="max-height: 200px; overflow-y: auto; border-color: #ced4da;">
                  <div *ngIf="selectedBranches.length === 0" class="text-muted text-center p-2">
                    Please select a branch above to see RM names.
                  </div>
                  <div *ngIf="selectedBranches.length > 0 && loadingRmNames" class="text-center p-2">
                    <div class="spinner-border spinner-border-sm text-primary"></div> Loading...
                  </div>
                  <div *ngIf="selectedBranches.length > 0 && !loadingRmNames && availableRmNames.length === 0" class="text-muted text-center p-2">
                    No RM names found for this branch.
                  </div>
                  <ng-container *ngIf="selectedBranches.length > 0 && !loadingRmNames && availableRmNames.length > 0">
                    <div class="mb-2">
                      <input type="text" class="form-control form-control-sm" placeholder="Search RM names..." [(ngModel)]="rmSearchTerm">
                    </div>
                    <div class="form-check border-bottom pb-2 mb-2">
                      <input class="form-check-input" type="checkbox" id="selectAllRms" 
                             [checked]="allRmsSelected" (change)="toggleAllRms($event)">
                      <label class="form-check-label fw-bold" for="selectAllRms">
                        All Relationship Managers
                      </label>
                    </div>
                    <div class="form-check" *ngFor="let rm of filteredRms; let i = index">
                      <input class="form-check-input" type="checkbox" [id]="'rm_' + i" 
                             [checked]="selectedRms.includes(rm)" (change)="toggleRm(rm, $event)">
                      <label class="form-check-label" [for]="'rm_' + i">
                        {{ rm }}
                      </label>
                    </div>
                  </ng-container>
                </div>
              </div>
            </ng-container>

            

            <!-- POSP Assignment Filter -->
            <ng-container *ngIf="newUser.role === 'POSP'">
              <div class="form-group">
                <label>Assigned POSP Names</label>
                <div class="product-types-container border rounded p-2 mt-1" style="max-height: 200px; overflow-y: auto; border-color: #ced4da;">
                  <div *ngIf="availablePospNames.length === 0" class="text-muted text-center p-2">
                    Loading POSP names or none available...
                  </div>
                  <ng-container *ngIf="availablePospNames.length > 0">
                    <div class="mb-2">
                      <input type="text" class="form-control form-control-sm" placeholder="Search POSP names..." [(ngModel)]="pospSearchTerm" name="pospSearchTerm">
                    </div>
                    <div class="form-check border-bottom pb-2 mb-2">
                      <input class="form-check-input" type="checkbox" id="selectAllPosps" 
                             [checked]="allPospsSelected" (change)="toggleAllPosps($event)">
                      <label class="form-check-label fw-bold" for="selectAllPosps">
                        All POSP Names
                      </label>
                    </div>
                    <div class="form-check" *ngFor="let posp of filteredPosps; let i = index">
                      <input class="form-check-input" type="checkbox" [id]="'posp_' + i" 
                             [checked]="selectedPosps.includes(posp)" (change)="togglePosp(posp, $event)">
                      <label class="form-check-label" [for]="'posp_' + i">
                        {{ posp }}
                      </label>
                    </div>
                  </ng-container>
                </div>
              </div>
            </ng-container>

            <!-- Optional RENEWER Assignment Mode & Filters -->
            <ng-container *ngIf="newUser.role === 'RENEWER'">
              
              <div class="form-group">
                <label>Assignment Mode</label>
                <div class="d-flex gap-3 mt-2">
                  <div class="form-check">
                    <input class="form-check-input" type="radio" name="assignmentMode" id="modeProduct" value="product" [(ngModel)]="assignmentMode">
                    <label class="form-check-label" for="modeProduct">By Product & Premium</label>
                  </div>
                  <div class="form-check">
                    <input class="form-check-input" type="radio" name="assignmentMode" id="modeCustomer" value="customer" [(ngModel)]="assignmentMode" (change)="onAssignmentModeChange()">
                    <label class="form-check-label" for="modeCustomer">By Customer & Premium</label>
                  </div>
                </div>
              </div>

              <!-- Product Types List -->
              <div class="form-group" *ngIf="assignmentMode === 'product'">
                <label>Assigned Product Types</label>
                <div class="product-types-container border rounded p-2 mt-1" style="max-height: 200px; overflow-y: auto; border-color: #ced4da;">
                  <div class="form-check border-bottom pb-2 mb-2">
                    <input class="form-check-input" type="checkbox" id="selectAllProducts" 
                           [checked]="allProductTypesSelected" (change)="toggleAllProductTypes($event)">
                    <label class="form-check-label fw-bold" for="selectAllProducts">
                      All Products
                    </label>
                  </div>
                  <div class="form-check" *ngFor="let type of availableProductTypes; let i = index">
                    <input class="form-check-input" type="checkbox" [id]="'type_' + i" 
                           [checked]="selectedProductTypes.includes(type)" (change)="toggleProductType(type, $event)">
                    <label class="form-check-label" [for]="'type_' + i">
                      {{ type }}
                    </label>
                  </div>
                </div>
              </div>

              <!-- Customer Selection List -->
              <div class="form-group" *ngIf="assignmentMode === 'customer'">
                <label>Assigned Customers (Select Branch First)</label>
                <div class="product-types-container border rounded p-2 mt-1" style="max-height: 200px; overflow-y: auto; border-color: #ced4da;">
                  <div *ngIf="selectedBranches.length === 0" class="text-muted text-center p-2">
                    Please select a branch above to see customers.
                  </div>
                  <div *ngIf="selectedBranches.length > 0 && loadingCustomers" class="text-center p-2">
                    <div class="spinner-border spinner-border-sm text-primary"></div> Loading...
                  </div>
                  <div *ngIf="selectedBranches.length > 0 && !loadingCustomers && availableCustomers.length === 0" class="text-muted text-center p-2">
                    No customers found for this branch.
                  </div>
                  <ng-container *ngIf="selectedBranches.length > 0 && !loadingCustomers && availableCustomers.length > 0">
                    <div class="mb-2">
                      <input type="text" class="form-control form-control-sm" placeholder="Search customers..." [(ngModel)]="customerSearchTerm">
                    </div>
                    <div class="form-check border-bottom pb-2 mb-2">
                      <input class="form-check-input" type="checkbox" id="selectAllCustomers" 
                             [checked]="allCustomersSelected" (change)="toggleAllCustomers($event)">
                      <label class="form-check-label fw-bold" for="selectAllCustomers">
                        All Customers
                      </label>
                    </div>
                    <div class="form-check" *ngFor="let cust of filteredCustomers; let i = index">
                      <input class="form-check-input" type="checkbox" [id]="'cust_' + i" 
                             [checked]="selectedCustomers.includes(cust)" (change)="toggleCustomer(cust, $event)">
                      <label class="form-check-label" [for]="'cust_' + i">
                        {{ cust }}
                      </label>
                    </div>
                  </ng-container>
                </div>
              </div>
              
              <div class="form-group">
                <label>Assigned Premium Range</label>
                  <div style="max-height: 200px; overflow-y: auto; padding: 10px; border: 1px solid #ced4da; border-radius: 4px; background: #fff;">
                    <div class="form-check border-bottom pb-2 mb-2">
                      <input class="form-check-input" type="checkbox" id="premium_all" 
                             [checked]="allPremiumRangesSelected" (change)="toggleAllPremiumRanges($event)">
                      <label class="form-check-label fw-bold" for="premium_all">
                        All Premium Ranges
                      </label>
                    </div>
                    <div class="form-check" *ngFor="let range of availablePremiumRanges; let i = index">
                      <input class="form-check-input" type="checkbox" [id]="'premium_' + i" 
                             [checked]="selectedPremiumRanges.includes(range)" (change)="togglePremiumRange(range, $event)">
                      <label class="form-check-label" [for]="'premium_' + i">
                        {{ range }}
                      </label>
                    </div>
                  </div>
              </div>
            </ng-container>
          </div>

          <button class="btn btn-primary w-100 mt-4" (click)="createUser()" [disabled]="loading">
            <span *ngIf="!loading"><i class="bi bi-plus-circle"></i> Create User</span>
            <span *ngIf="loading" class="spinner-border spinner-border-sm"></span>
          </button>
          
          <div *ngIf="message" class="alert mt-3" [class.alert-success]="success" [class.alert-danger]="!success">
            <i class="bi" [class.bi-check-circle-fill]="success" [class.bi-exclamation-triangle-fill]="!success"></i>
            {{ message }}
          </div>

          <button class="btn btn-outline-secondary w-100 mt-3" (click)="openUserList()">
            <i class="bi bi-list-ul"></i> View All Users
          </button>
        </div>

        <!-- Bulk Assign via Excel -->
        <div class="card-body pt-4" *ngIf="activeTab === 'bulk-assign'">
          
          <div class="modern-form-group mb-4">
            <label class="modern-label">Assign To Renewer</label>
            <div class="modern-input-wrapper">
              <i class="bi bi-person-badge modern-input-icon"></i>
              <select class="form-select modern-select" [(ngModel)]="uploadSelectedRenewer">
                <option value="" disabled selected>Choose a renewer from the list...</option>
                <option *ngFor="let user of getRenewerUsers()" [value]="user.username">{{ user.username }}</option>
              </select>
            </div>
          </div>

          <div class="modern-form-group mb-4">
            <label class="modern-label">Target Branch</label>
            <div class="modern-input-wrapper">
              <i class="bi bi-building modern-input-icon"></i>
              <select class="form-select modern-select" [(ngModel)]="uploadSelectedBranch">
                <option value="" disabled selected>Choose the associated branch...</option>
                <option *ngFor="let branch of availableBranches" [value]="branch">{{ branch }}</option>
              </select>
            </div>
          </div>

          <div class="modern-form-group mb-5">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <label class="modern-label mb-0">Upload Excel Data</label>
              <button class="btn btn-sm modern-format-btn" (click)="downloadFormatExcel()" title="Download the required Excel template">
                <i class="bi bi-file-earmark-arrow-down me-1"></i> Get Template
              </button>
            </div>
            
            <div class="modern-file-dropzone" [class.has-file]="selectedExcelFile">
              <input type="file" class="modern-file-input" accept=".xlsx, .xls" (change)="onExcelFileSelected($event)" id="excelUpload">
              <label for="excelUpload" class="modern-file-label text-center w-100 py-4 cursor-pointer">
                <i class="bi bi-cloud-arrow-up text-primary mb-2" style="font-size: 2rem;"></i>
                <span class="d-block fw-semibold text-dark">{{ selectedExcelFile ? selectedExcelFile.name : 'Click to browse or drag file here' }}</span>
                <span class="d-block text-muted small mt-1">Must exactly match the provided template columns</span>
              </label>
            </div>
          </div>

          <button class="btn modern-submit-btn w-100" (click)="uploadExcelAndAssign()" [disabled]="uploadingExcel || !uploadSelectedRenewer || !uploadSelectedBranch || !selectedExcelFile">
            <span *ngIf="!uploadingExcel"><i class="bi bi-rocket-takeoff me-2"></i> Upload and Assign Policies</span>
            <span *ngIf="uploadingExcel" class="spinner-border spinner-border-sm"></span>
          </button>

          <div *ngIf="uploadMessage" class="alert mt-3" [class.alert-success]="uploadSuccess" [class.alert-danger]="!uploadSuccess">
            <i class="bi" [class.bi-check-circle-fill]="uploadSuccess" [class.bi-exclamation-triangle-fill]="!uploadSuccess"></i>
            {{ uploadMessage }}
          </div>
        </div>

        <!-- Client Portal Logins Tab -->
        <div class="card-body cp-workspace pt-2" *ngIf="activeTab === 'client-portal'">
          <!-- Shareable Credentials Banner after create/reset -->
          <div *ngIf="lastGeneratedCredentials" class="cp-cred-banner mb-4">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
              <div class="min-w-0">
                <div class="d-flex align-items-center flex-wrap gap-2 mb-1.5">
                  <span class="cp-pill-success"><i class="bi bi-check-circle-fill"></i> Credentials Ready</span>
                  <span class="fw-bold text-dark">{{ lastGeneratedCredentials.clientName }}</span>
                  <span class="cp-code-chip">{{ lastGeneratedCredentials.customerCode }}</span>
                </div>
                <div class="cp-cred-grid">
                  <span><span class="text-muted">Portal:</span> <code class="cp-code-val text-primary">{{ lastGeneratedCredentials.portalUrl }}</code></span>
                  <span><span class="text-muted">Login ID:</span> <code class="cp-code-val">{{ lastGeneratedCredentials.loginId }}</code></span>
                  <span><span class="text-muted">Password:</span> <code class="cp-code-val">{{ lastGeneratedCredentials.password }}</code></span>
                  <span *ngIf="lastGeneratedCredentials.policyCount != null"><span class="text-muted">Policies:</span> <strong>{{ lastGeneratedCredentials.policyCount }}</strong></span>
                </div>
              </div>
              <div class="d-flex align-items-center gap-2 flex-shrink-0">
                <button type="button" class="cp-copy-btn" (click)="copyClientCredentials(lastGeneratedCredentials)">
                  <i class="bi" [ngClass]="credentialsCopied ? 'bi-check2-all' : 'bi-clipboard'"></i>
                  {{ credentialsCopied ? 'Copied!' : 'Copy Credentials' }}
                </button>
                <button type="button" class="cp-icon-ghost-btn" (click)="lastGeneratedCredentials = null" title="Dismiss">
                  <i class="bi bi-x-lg"></i>
                </button>
              </div>
            </div>
          </div>

          <!-- Unified Split Workspace: Generate Client Portal Login -->
          <div class="cp-split-card mb-4">
            <div class="cp-split-header">
              <div class="d-flex align-items-center gap-2.5">
                <div class="cp-header-icon">
                  <i class="bi bi-globe2"></i>
                </div>
                <div>
                  <h5 class="mb-0 fw-bold text-dark" style="font-size: 1.02rem;">Generate Client Portal Login</h5>
                  <p class="mb-0 text-muted" style="font-size: 0.82rem;">Link one Login ID to a client's Customer Code so they can access all their policies at <span class="text-primary fw-medium">client.shareindiainsurance.com</span></p>
                </div>
              </div>
            </div>

            <div class="cp-split-body">
              <!-- Left Column: Client Directory Search & Picker -->
              <div class="cp-picker-pane">
                <div class="cp-pane-label">
                  <span class="cp-step-num">1</span> Select Client Account
                </div>

                <div class="cp-search-pill mb-3">
                  <i class="bi bi-search text-muted"></i>
                  <input type="text" class="cp-search-input"
                         placeholder="Search code, company name, policy #..."
                         [(ngModel)]="clientCustomerQuery"
                         (input)="onClientCustomerSearchInput()"
                         (keyup.enter)="searchClientCustomers()">
                  <button *ngIf="clientCustomerQuery" type="button" class="cp-search-clear"
                          (click)="clientCustomerQuery = ''; searchClientCustomers()" title="Clear search">
                    <i class="bi bi-x-circle-fill"></i>
                  </button>
                  <div *ngIf="searchingClientCustomers" class="spinner-border spinner-border-sm text-primary flex-shrink-0" style="width: 14px; height: 14px;"></div>
                </div>

                <div class="cp-customer-list">
                  <div *ngIf="searchingClientCustomers && clientCustomerResults.length === 0" class="cp-list-empty">
                    <div class="spinner-border spinner-border-sm text-primary mb-2"></div>
                    <div>Searching customers...</div>
                  </div>
                  <div *ngIf="!searchingClientCustomers && clientCustomerResults.length === 0" class="cp-list-empty">
                    <i class="bi bi-search fs-4 opacity-50 mb-1"></i>
                    <div>No matching customer codes found</div>
                  </div>

                  <div *ngFor="let cust of clientCustomerResults"
                       class="cp-customer-row"
                       [class.selected]="newClientAccount.customerCode === cust.customerCode"
                       (click)="selectCustomerForClientPortal(cust)">
                    <div class="cp-avatar" [class.selected]="newClientAccount.customerCode === cust.customerCode">
                      {{ getClientInitials(cust.clientName) }}
                    </div>
                    <div class="cp-customer-meta">
                      <div class="cp-customer-name" [title]="cust.clientName">{{ cust.clientName }}</div>
                      <div class="cp-customer-tags">
                        <span class="cp-code-chip">{{ cust.customerCode }}</span>
                        <span class="cp-policy-chip">{{ cust.policyCount }} {{ cust.policyCount === 1 ? 'Policy' : 'Policies' }}</span>
                        <span *ngIf="cust.existingLoginIds?.length > 0" class="cp-has-login-chip" title="Existing portal login configured">
                          <i class="bi bi-check-circle-fill"></i> Active
                        </span>
                      </div>
                      <div *ngIf="cust.email && !cust.email.includes('@default.com')" class="cp-customer-email" [title]="cust.email">{{ cust.email }}</div>
                    </div>
                    <i class="bi flex-shrink-0"
                       [ngClass]="newClientAccount.customerCode === cust.customerCode ? 'bi-check-circle-fill text-primary' : 'bi-chevron-right text-muted opacity-50'"></i>
                  </div>
                </div>
              </div>

              <!-- Right Column: Credentials Form -->
              <div class="cp-form-pane">
                <div class="cp-pane-label">
                  <span class="cp-step-num">2</span> Configure Login Credentials
                </div>

                <div *ngIf="!selectedClientCustomer && !newClientAccount.customerCode" class="cp-empty-selection">
                  <div class="cp-empty-icon">
                    <i class="bi bi-person-vcard"></i>
                  </div>
                  <div class="fw-semibold text-dark mb-1">Choose a client from the directory</div>
                  <p class="text-muted small mb-0" style="max-width: 300px;">
                    Click any client on the left to automatically link every policy under their Customer Code.
                  </p>
                </div>

                <div *ngIf="selectedClientCustomer || newClientAccount.customerCode" class="cp-form-content">
                  <!-- Selected Customer Summary Pill -->
                  <div class="cp-selected-banner mb-3">
                    <div class="d-flex align-items-center gap-2.5 min-w-0">
                      <div class="cp-selected-badge-icon">
                        <i class="bi bi-building-check"></i>
                      </div>
                      <div class="min-w-0">
                        <div class="d-flex align-items-center flex-wrap gap-2">
                          <span class="fw-bold font-monospace text-primary" style="font-size: 0.95rem;">{{ newClientAccount.customerCode }}</span>
                          <span *ngIf="selectedClientCustomer" class="cp-linked-pill">
                            {{ selectedClientCustomer.policyCount }} {{ selectedClientCustomer.policyCount === 1 ? 'Policy' : 'Policies' }} Linked
                          </span>
                        </div>
                        <div class="text-muted text-truncate" style="font-size: 0.78rem;">All policies under this Customer Code will sync automatically</div>
                      </div>
                    </div>
                    <button type="button" class="cp-link-btn flex-shrink-0" (click)="clearSelectedClientCustomer()">
                      Change
                    </button>
                  </div>

                  <!-- Clean Compact Inputs -->
                  <div class="row g-3">
                    <div class="col-12">
                      <label class="cp-field-label">Client / Company Name</label>
                      <input type="text" class="cp-input" [(ngModel)]="newClientAccount.clientName" placeholder="Company or Client Name">
                    </div>

                    <div class="col-12 col-sm-6">
                      <label class="cp-field-label">Client Email</label>
                      <input type="email" class="cp-input" [(ngModel)]="newClientAccount.email" placeholder="client@company.com">
                    </div>

                    <div class="col-12 col-sm-6">
                      <label class="cp-field-label">Login ID <span class="text-danger">*</span></label>
                      <input type="text" class="cp-input font-monospace" [(ngModel)]="newClientAccount.loginId" placeholder="e.g. SIIBPL03799">
                    </div>

                    <div class="col-12">
                      <label class="cp-field-label">Portal Password <span class="text-danger">*</span></label>
                      <div class="cp-password-box">
                        <input [type]="showNewClientPassword ? 'text' : 'password'"
                               class="cp-password-input font-monospace"
                               [(ngModel)]="newClientAccount.password"
                               placeholder="Minimum 6 characters">
                        <button type="button" class="cp-pwd-icon-btn" (click)="showNewClientPassword = !showNewClientPassword" [title]="showNewClientPassword ? 'Hide password' : 'Show password'">
                          <i class="bi" [ngClass]="showNewClientPassword ? 'bi-eye-slash' : 'bi-eye'"></i>
                        </button>
                        <button type="button" class="cp-auto-btn" (click)="generateRandomClientPassword()" title="Auto-generate strong password">
                          <i class="bi bi-stars"></i> Generate
                        </button>
                      </div>
                    </div>
                  </div>

                  <div *ngIf="clientPortalError" class="cp-error-box mt-3">
                    <i class="bi bi-exclamation-circle-fill"></i>
                    <span>{{ clientPortalError }}</span>
                  </div>

                  <button type="button" class="cp-submit-btn w-100 mt-4"
                          (click)="createClientPortalAccount()"
                          [disabled]="creatingClientAccount || !newClientAccount.customerCode || !newClientAccount.loginId || !newClientAccount.password">
                    <span *ngIf="!creatingClientAccount"><i class="bi bi-key-fill me-2"></i>Generate Client Portal Login</span>
                    <span *ngIf="creatingClientAccount" class="spinner-border spinner-border-sm"></span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Existing Client Portal Accounts Table -->
          <div class="cp-table-card">
            <div class="cp-table-toolbar">
              <div class="d-flex align-items-center gap-2">
                <span class="cp-table-icon"><i class="bi bi-shield-check"></i></span>
                <h5 class="mb-0 fw-bold text-dark" style="font-size: 0.98rem;">Existing Client Logins</h5>
                <span class="cp-count-pill">{{ clientAccounts.length }} {{ clientAccounts.length === 1 ? 'account' : 'accounts' }}</span>
              </div>
              <div class="d-flex align-items-center gap-2">
                <div class="cp-search-pill cp-search-pill-sm" style="width: 260px;">
                  <i class="bi bi-search text-muted"></i>
                  <input type="text" class="cp-search-input"
                         placeholder="Filter client, code, login ID..."
                         [(ngModel)]="clientAccountSearchTerm">
                  <button *ngIf="clientAccountSearchTerm" type="button" class="cp-search-clear" (click)="clientAccountSearchTerm = ''">
                    <i class="bi bi-x-circle-fill"></i>
                  </button>
                </div>
                <button type="button" class="cp-refresh-pill" (click)="loadClientAccounts()" title="Refresh client logins">
                  <i class="bi bi-arrow-clockwise"></i>
                </button>
              </div>
            </div>

            <div class="table-responsive">
              <table class="table cp-table align-middle mb-0">
                <thead>
                  <tr>
                    <th class="ps-4">Client / Company</th>
                    <th>Login ID</th>
                    <th>Linked Policies</th>
                    <th>Last Login</th>
                    <th>Status</th>
                    <th class="text-end pe-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngIf="loadingClientAccounts">
                    <td colspan="6" class="text-center py-5 text-muted">
                      <div class="spinner-border spinner-border-sm text-primary me-2"></div>Loading client logins...
                    </td>
                  </tr>
                  <tr *ngIf="!loadingClientAccounts && filteredClientAccounts.length === 0">
                    <td colspan="6" class="text-center py-5">
                      <div class="text-muted">
                        <i class="bi bi-inbox fs-3 d-block mb-1 opacity-50"></i>
                        <div class="fw-medium text-dark mb-0.5" style="font-size: 0.9rem;">No client portal logins yet</div>
                        <small>Select a client above and click "Generate Client Portal Login" to create credentials.</small>
                      </div>
                    </td>
                  </tr>
                  <tr *ngFor="let acc of filteredClientAccounts">
                    <td class="ps-4">
                      <div class="d-flex align-items-center gap-2.5">
                        <div class="cp-avatar cp-avatar-sm">{{ getClientInitials(acc.clientName) }}</div>
                        <div class="min-w-0">
                          <div class="fw-semibold text-dark text-truncate" style="max-width: 260px;" [title]="acc.clientName">{{ acc.clientName }}</div>
                          <div class="d-flex align-items-center flex-wrap gap-1.5 mt-0.5">
                            <span class="cp-code-chip">{{ acc.customerCode }}</span>
                            <small *ngIf="acc.email && !acc.email.includes('@default.com')" class="text-muted text-truncate" style="max-width: 200px;">{{ acc.email }}</small>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span class="cp-login-badge">{{ acc.loginId }}</span>
                    </td>
                    <td>
                      <span class="cp-policy-chip-blue">{{ acc.policyCount }} {{ acc.policyCount === 1 ? 'Policy' : 'Policies' }}</span>
                    </td>
                    <td class="text-muted small">
                      {{ acc.lastLoginAt ? (acc.lastLoginAt | date:'dd MMM yyyy, hh:mm a') : 'Never' }}
                    </td>
                    <td>
                      <span class="badge rounded-pill px-2.5 py-1 fw-semibold d-inline-flex align-items-center gap-1.5"
                            [ngClass]="acc.active ? 'bg-success-subtle text-success border border-success-subtle' : 'bg-danger-subtle text-danger border border-danger-subtle'">
                        <span class="status-indicator-dot" [ngClass]="acc.active ? 'bg-success' : 'bg-danger'"></span>
                        {{ acc.active ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="text-end pe-4 text-nowrap">
                      <div class="d-inline-flex align-items-center gap-1.5">
                        <button type="button" class="btn btn-sm btn-action btn-action-edit" (click)="openEditClientAccount(acc)" title="Edit / Reset Password">
                          <i class="bi bi-pencil-square"></i>
                        </button>
                        <button type="button" class="btn btn-sm btn-action"
                                [ngClass]="acc.active ? 'btn-action-deactivate' : 'btn-action-activate'"
                                (click)="toggleClientAccountStatus(acc)"
                                [title]="acc.active ? 'Deactivate Client Access' : 'Activate Client Access'">
                          <i class="bi" [class.bi-person-slash]="acc.active" [class.bi-person-check-fill]="!acc.active"></i>
                        </button>
                        <button type="button" class="btn btn-sm btn-action btn-action-delete" (click)="deleteClientAccountConfirm(acc)" title="Delete Client Login">
                          <i class="bi bi-trash3-fill"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

      </div>
    </div>

    <!-- Users List Modal -->
    <div class="modal-overlay" *ngIf="showUserList" (click)="closeUserList()">
      <div class="custom-modal-content users-list-modal" (click)="$event.stopPropagation()">
        
        <!-- Modal Header -->
        <div class="modal-header d-flex align-items-center justify-content-between px-4 py-3 bg-white border-bottom">
          <div class="d-flex align-items-center gap-2">
            <div class="modal-icon-circle bg-primary-subtle text-primary">
              <i class="bi bi-people-fill fs-5"></i>
            </div>
            <div>
              <div class="d-flex align-items-center gap-2">
                <h4 class="mb-0 fw-bold text-dark">System Users</h4>
                <span class="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle px-2.5 py-1">
                  {{ users.length }} users
                </span>
              </div>
              <small class="text-muted">Manage system users, assigned branches, roles and permissions</small>
            </div>
          </div>
          <button type="button" class="edit-modal-close-btn" (click)="closeUserList()" title="Close">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <!-- Filter & Search Toolbar -->
        <div class="px-4 py-2.5 bg-light border-bottom d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div class="users-toolbar-search flex-grow-1" style="max-width: 360px;">
            <i class="bi bi-search text-muted"></i>
            <input type="text" class="users-toolbar-search-input"
                   placeholder="Search username, email, branch, product..."
                   [(ngModel)]="userSearchTerm">
            <button *ngIf="userSearchTerm" type="button" (click)="userSearchTerm = ''"
                    class="btn btn-sm p-0 border-0 bg-transparent text-muted"
                    style="line-height: 1;">
              <i class="bi bi-x-circle-fill"></i>
            </button>
          </div>

          <div class="d-flex align-items-center gap-2">
            <label class="small text-muted fw-semibold mb-0 text-nowrap">Filter Role:</label>
            <select class="form-select users-toolbar-select"
                    [(ngModel)]="userRoleFilter">
              <option value="">All Roles</option>
              <option value="ADMIN">Admin</option>
              <option value="RENEWER">Renewer</option>
              <option value="CLAIMS_MANAGER">Claims Manager</option>
              <option value="UNDERWRITING_MANAGER">Underwriting Manager</option>
              <option value="SALES_MANAGER">Sales Manager</option>
              <option value="CLAIMS">Claims Member</option>
              <option value="SALES">Sales Member</option>
              <option value="UNDERWRITING">Underwriting Member</option>
              <option value="SERVICING">Servicing</option>
              <option value="MIS">MIS</option>
              <option value="RM">RM</option>
              <option value="POSP">POSP</option>
            </select>
          </div>
        </div>

        <!-- Modal Body (Table) -->
        <div class="modal-body p-0" style="overflow-y: auto; overflow-x: hidden; max-height: calc(88vh - 185px);">
          <div *ngIf="loadingUsers" class="text-center py-5">
            <div class="spinner-border text-primary" role="status">
              <span class="visually-hidden">Loading...</span>
            </div>
            <p class="text-muted small mt-2">Loading system users...</p>
          </div>

          <div *ngIf="!loadingUsers && filteredUsers.length === 0" class="text-center py-5 text-muted">
            <i class="bi bi-person-x fs-1 d-block mb-2 text-secondary opacity-50"></i>
            <h6 class="fw-semibold">No users found</h6>
            <p class="small text-muted mb-0">Try adjusting your search query or filter.</p>
          </div>

          <div class="m-0" *ngIf="!loadingUsers && filteredUsers.length > 0">
            <table class="table table-hover align-middle mb-0 user-modern-table">
              <thead>
                <tr>
                  <th class="ps-4" style="width: 24%;">Username</th>
                  <th style="width: 15%;">Role</th>
                  <th style="width: 37%;">Assigned Details</th>
                  <th style="width: 10%;">Status</th>
                  <th class="text-end pe-4" style="width: 14%;">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let user of filteredUsers">
                  <!-- Username with Avatar -->
                  <td class="ps-4">
                    <div class="d-flex align-items-center gap-2 min-w-0">
                      <div class="user-avatar-circle" [ngClass]="user.active ? 'bg-primary text-white' : 'bg-secondary text-white'">
                        {{ (user.username || 'U').substring(0, 1).toUpperCase() }}
                      </div>
                      <div class="min-w-0 flex-grow-1">
                        <div class="fw-bold text-dark text-truncate user-select-all" [title]="user.username">{{ user.username }}</div>
                        <div class="text-muted" style="font-size: 0.72rem;">ID #{{ user.id }}</div>
                        <div *ngIf="user.email" class="text-primary text-truncate" style="font-size: 0.74rem;" [title]="user.email">
                          <i class="bi bi-envelope me-1"></i>{{ user.email }}
                        </div>
                        <div *ngIf="!user.email" class="text-muted fst-italic" style="font-size: 0.71rem;">
                          No email set
                        </div>
                      </div>
                    </div>
                  </td>

                  <!-- Role Badge -->
                  <td>
                    <span class="badge rounded-pill fw-semibold px-2 py-1 user-wrap-badge" [ngClass]="getRoleBadgeClass(user.role)">
                      {{ getRoleDisplay(user.role) }}
                    </span>
                  </td>

                  <!-- Assigned Details -->
                  <td>
                    <div class="d-flex flex-column gap-1 min-w-0" style="font-size: 0.8rem;">
                      <!-- Branch -->
                      <div *ngIf="user.assignedBranch" class="d-flex align-items-start gap-1 text-secondary">
                        <i class="bi bi-geo-alt-fill text-danger flex-shrink-0 mt-1"></i>
                        <span class="fw-medium text-dark text-break">{{ user.assignedBranch }}</span>
                      </div>
                      <div *ngIf="!user.assignedBranch && (user.role?.includes('RENEWER') || user.role?.includes('MANAGER'))" class="d-flex align-items-center gap-1 text-muted small">
                        <i class="bi bi-globe text-primary flex-shrink-0"></i>
                        <span>All Branches</span>
                      </div>

                      <!-- Assigned Customers (Renewer Customer Mode) -->
                      <div *ngIf="user.assignedCustomers && user.assignedCustomers !== 'null'" class="d-flex flex-wrap gap-1 align-items-center">
                        <span class="badge bg-warning-subtle text-dark border border-warning-subtle user-wrap-badge" [title]="user.assignedCustomers" style="cursor: help;">
                          <i class="bi bi-person-check me-1"></i>Customers: {{ user.assignedCustomers.split(',').length > 2 ? (user.assignedCustomers.split(',').slice(0, 2).join(', ') + ' +' + (user.assignedCustomers.split(',').length - 2) + ' more') : user.assignedCustomers }}
                        </span>
                      </div>

                      <!-- Product Types -->
                      <div *ngIf="user.assignedProductType && (!user.assignedCustomers || user.assignedCustomers === 'null')" class="d-flex flex-wrap gap-1 align-items-center">
                        <ng-container *ngIf="user.assignedProductType.split(',').length <= 3">
                          <span class="badge bg-light text-primary border user-wrap-badge" *ngFor="let t of user.assignedProductType.split(',')">
                            {{ t }}
                          </span>
                        </ng-container>
                        <ng-container *ngIf="user.assignedProductType.split(',').length > 3">
                          <span class="badge bg-light text-primary border user-wrap-badge" *ngFor="let t of user.assignedProductType.split(',').slice(0, 2)">
                            {{ t }}
                          </span>
                          <span class="badge bg-primary-subtle text-primary border border-primary-subtle" [title]="user.assignedProductType" style="cursor: help;">
                            +{{ user.assignedProductType.split(',').length - 2 }} more
                          </span>
                        </ng-container>
                      </div>
                      <div *ngIf="!user.assignedProductType && (!user.assignedCustomers || user.assignedCustomers === 'null') && (user.role?.includes('RENEWER') || user.role?.includes('MANAGER'))" class="d-flex align-items-center gap-1 text-muted small">
                        <span class="badge bg-light text-secondary border">All Policy Types</span>
                      </div>

                      <!-- Premium Range -->
                      <div *ngIf="user.assignedPremiumRange" class="d-flex align-items-start gap-1 text-muted small">
                        <i class="bi bi-currency-rupee text-success flex-shrink-0 mt-1"></i>
                        <span class="text-break">{{ user.assignedPremiumRange }}</span>
                      </div>

                      <!-- RM / POSP -->
                      <div *ngIf="user.assignedRm" class="d-flex align-items-start gap-1 text-muted small">
                        <i class="bi bi-person-badge flex-shrink-0 mt-1"></i>
                        <span class="text-break" [title]="user.assignedRm">RM: {{ user.assignedRm.split(',').length > 2 ? (user.assignedRm.split(',').slice(0, 2).join(', ') + ' +' + (user.assignedRm.split(',').length - 2) + ' more') : user.assignedRm }}</span>
                      </div>
                      <div *ngIf="user.assignedPosp" class="d-flex align-items-start gap-1 text-muted small">
                        <i class="bi bi-person-vcard flex-shrink-0 mt-1"></i>
                        <span class="text-break" [title]="user.assignedPosp">POSP: {{ user.assignedPosp.split(',').length > 2 ? (user.assignedPosp.split(',').slice(0, 2).join(', ') + ' +' + (user.assignedPosp.split(',').length - 2) + ' more') : user.assignedPosp }}</span>
                      </div>

                      <!-- All Access Fallback -->
                      <div *ngIf="!user.assignedProductType && !user.assignedCustomers && !user.assignedBranch && !user.assignedPremiumRange && !user.assignedRm && !user.assignedPosp" class="text-muted fst-italic">
                        <span class="badge bg-light text-secondary border">All (Unrestricted)</span>
                      </div>
                    </div>
                  </td>

                  <!-- Status -->
                  <td>
                    <span class="badge rounded-pill px-2.5 py-1 fw-semibold d-inline-flex align-items-center gap-1.5"
                          [ngClass]="user.active ? 'bg-success-subtle text-success border border-success-subtle' : 'bg-danger-subtle text-danger border border-danger-subtle'">
                      <span class="status-indicator-dot" [ngClass]="user.active ? 'bg-success' : 'bg-danger'"></span>
                      {{ user.active ? 'Active' : 'Inactive' }}
                    </span>
                  </td>

                  <!-- Action Buttons -->
                  <td class="text-end pe-4 text-nowrap">
                    <div class="d-inline-flex align-items-center justify-content-end gap-1.5">
                      <button class="btn btn-sm btn-action btn-action-edit" 
                              (click)="openEditUser(user)" 
                              title="Edit User">
                        <i class="bi bi-pencil-square"></i>
                      </button>

                      <button class="btn btn-sm btn-action" 
                              [ngClass]="user.active ? 'btn-action-deactivate' : 'btn-action-activate'"
                              (click)="toggleUserStatus(user)" 
                              [title]="user.active ? 'Deactivate User' : 'Activate User'">
                        <i class="bi" [class.bi-person-slash]="user.active" [class.bi-person-check-fill]="!user.active"></i>
                      </button>

                      <button class="btn btn-sm btn-action btn-action-delete" 
                              (click)="hardDeleteUser(user)" 
                              title="Delete User">
                        <i class="bi bi-trash3-fill"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="modal-footer d-flex align-items-center justify-content-between px-4 py-2.5 bg-light border-top">
          <small class="text-muted">
            Showing <strong class="text-dark">{{ filteredUsers.length }}</strong> of {{ users.length }} users
          </small>
          <button class="btn btn-secondary px-4 py-1.5 rounded-pill fw-medium" (click)="closeUserList()">
            Close
          </button>
        </div>

      </div>
    </div>

    <!-- Custom Delete Confirmation Modal -->
    <div class="modal-overlay" *ngIf="userToDelete" style="z-index: 1050;" (click)="cancelDeleteUser()">
      <div class="custom-modal-content" style="max-width: 450px; border-top: 5px solid #dc3545;" (click)="$event.stopPropagation()">
        <div class="modal-header border-bottom-0 pb-0">
          <h4 class="text-danger mb-0"><i class="bi bi-exclamation-triangle-fill me-2"></i> Delete User</h4>
          <button class="btn-close" (click)="cancelDeleteUser()"></button>
        </div>
        <div class="modal-body py-4">
          <p class="fs-5 mb-2">Are you sure you want to delete <strong>{{ userToDelete.username }}</strong>?</p>
          <p class="text-muted mb-0">They will lose all access to the system immediately. This action <strong>cannot</strong> be undone.</p>
        </div>
        <div class="modal-footer border-top-0 pt-0 gap-2">
          <button class="btn btn-light" (click)="cancelDeleteUser()">Cancel</button>
          <button class="btn btn-danger" (click)="confirmDeleteUser()">Yes, Delete User</button>
        </div>
      </div>
    </div>

    <!-- Edit User Modal -->
    <div class="modal-overlay" *ngIf="editingUser" style="z-index: 1055;" (click)="cancelEditUser()">
      <div class="custom-modal-content edit-user-modal"
           [class.edit-user-modal-wide]="['RENEWER', 'CLAIMS_MANAGER', 'UNDERWRITING_MANAGER', 'RM'].includes(getCleanRole(editingUser.role))"
           (click)="$event.stopPropagation()">
        <!-- Modal Header -->
        <div class="edit-modal-header d-flex align-items-center justify-content-between px-4 py-3">
          <div class="d-flex align-items-center gap-3">
            <div class="edit-user-avatar" [ngClass]="editingUser.active ? 'bg-primary text-white' : 'bg-secondary text-white'">
              {{ (editingUser.username || 'U').substring(0, 1).toUpperCase() }}
            </div>
            <div>
              <div class="d-flex align-items-center gap-2 flex-wrap">
                <h5 class="mb-0 fw-bold text-dark">{{ editingUser.username }}</h5>
                <span class="badge rounded-pill fw-semibold px-2.5 py-1" style="font-size: 0.72rem;" [ngClass]="getRoleBadgeClass(editingUser.role)">
                  {{ getRoleDisplay(editingUser.role) }}
                </span>
              </div>
              <small class="text-muted">Edit user profile, access scope &amp; password • ID #{{ editingUser.id }}</small>
            </div>
          </div>
          <button type="button" class="edit-modal-close-btn" (click)="cancelEditUser()" title="Close">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <!-- Modal Body -->
        <div class="edit-modal-body px-4 py-3">
          <!-- Section 1: Email Address -->
          <div class="edit-section-card mb-3">
            <div class="edit-section-title">
              <i class="bi bi-envelope-at-fill text-primary me-2"></i>Notification Email
            </div>
            <div class="input-group edit-input-group">
              <span class="input-group-text"><i class="bi bi-envelope"></i></span>
              <input type="email" class="form-control" [(ngModel)]="editEmail" placeholder="e.g. name@shareindia.co.in">
            </div>
            <small class="text-muted d-block mt-1.5" style="font-size: 0.78rem;">
              Used for automated pending-action reminders &amp; escalation emails.
            </small>
          </div>

          <!-- Section 2: Access Scope (Branches, Policy Types / Customers, RM, POSP, Premium Range) -->
          <div class="row g-3 mb-3" *ngIf="['RENEWER', 'SERVICING', 'MIS', 'RM', 'CLAIMS_MANAGER', 'UNDERWRITING_MANAGER'].includes(getCleanRole(editingUser.role))">
            <!-- Assigned Branches -->
            <div [ngClass]="['CLAIMS_MANAGER', 'UNDERWRITING_MANAGER', 'RENEWER', 'RM'].includes(getCleanRole(editingUser.role)) ? 'col-12 col-md-6' : 'col-12'">
              <div class="edit-section-card h-100">
                <div class="d-flex align-items-center justify-content-between mb-2">
                  <div class="edit-section-title mb-0">
                    <i class="bi bi-geo-alt-fill text-danger me-2"></i>Assigned Branches
                  </div>
                  <span class="badge bg-primary-subtle text-primary border border-primary-subtle rounded-pill" style="font-size: 0.72rem;">
                    {{ editAllBranchesSelected ? 'All Branches' : editSelectedBranches.length + ' selected' }}
                  </span>
                </div>
                <div class="edit-checklist-box">
                  <label class="edit-check-item edit-check-all" for="editSelectAllBranches">
                    <input class="form-check-input m-0" type="checkbox" id="editSelectAllBranches"
                           [checked]="editAllBranchesSelected" (change)="toggleEditAllBranches($event)">
                    <span class="fw-semibold text-dark">All Branches Globally</span>
                  </label>
                  <label class="edit-check-item" *ngFor="let b of availableBranches; let i = index" [for]="'edit_branch_' + i">
                    <input class="form-check-input m-0" type="checkbox" [id]="'edit_branch_' + i"
                           [checked]="editSelectedBranches.includes(b)" (change)="toggleEditBranch(b, $event)">
                    <span>{{ b }}</span>
                  </label>
                </div>
              </div>
            </div>

            <!-- Assigned Policy Types OR Specific Customers (for RENEWER, CLAIMS_MANAGER, UNDERWRITING_MANAGER) -->
            <div class="col-12 col-md-6" *ngIf="['CLAIMS_MANAGER', 'UNDERWRITING_MANAGER', 'RENEWER'].includes(getCleanRole(editingUser.role))">
              <div class="edit-section-card h-100">
                <!-- Mode Switcher for Renewer -->
                <div *ngIf="getCleanRole(editingUser.role) === 'RENEWER'" class="d-flex align-items-center justify-content-between gap-2 mb-2 pb-2 border-bottom">
                  <span class="text-muted fw-semibold" style="font-size: 0.76rem;">Assign By:</span>
                  <div class="btn-group btn-group-sm" role="group">
                    <button type="button" class="btn" [ngClass]="editAssignmentMode === 'product' ? 'btn-primary' : 'btn-outline-secondary'" style="font-size: 0.75rem; padding: 3px 10px;" (click)="setEditAssignmentMode('product')">
                      Policy Types
                    </button>
                    <button type="button" class="btn" [ngClass]="editAssignmentMode === 'customer' ? 'btn-primary' : 'btn-outline-secondary'" style="font-size: 0.75rem; padding: 3px 10px;" (click)="setEditAssignmentMode('customer')">
                      Specific Customers
                    </button>
                  </div>
                </div>

                <!-- Policy Types Mode -->
                <ng-container *ngIf="getCleanRole(editingUser.role) !== 'RENEWER' || editAssignmentMode === 'product'">
                  <div class="d-flex align-items-center justify-content-between mb-2">
                    <div class="edit-section-title mb-0">
                      <i class="bi bi-shield-check text-success me-2"></i>Assigned Policy Types
                    </div>
                    <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill" style="font-size: 0.72rem;">
                      {{ editAllProductTypesSelected ? 'All Types' : editSelectedProductTypes.length + ' selected' }}
                    </span>
                  </div>
                  <div class="edit-search-wrapper mb-2">
                    <i class="bi bi-search edit-search-icon"></i>
                    <input type="text" class="edit-search-input" placeholder="Search policy types..." [(ngModel)]="editProductTypeSearchTerm">
                  </div>
                  <div class="edit-checklist-box" style="max-height: 162px;">
                    <label class="edit-check-item edit-check-all" for="editSelectAllMgrProducts">
                      <input class="form-check-input m-0" type="checkbox" id="editSelectAllMgrProducts"
                             [checked]="editAllProductTypesSelected" (change)="toggleEditAllProductTypes($event)">
                      <span class="fw-semibold text-dark">All Policy Types</span>
                    </label>
                    <label class="edit-check-item" *ngFor="let type of editFilteredProductTypes; let i = index" [for]="'edit_mgr_type_' + i">
                      <input class="form-check-input m-0" type="checkbox" [id]="'edit_mgr_type_' + i"
                             [checked]="editSelectedProductTypes.includes(type)" (change)="toggleEditProductType(type, $event)">
                      <span>{{ type }}</span>
                    </label>
                  </div>
                </ng-container>

                <!-- Specific Customers Mode (Renewer only) -->
                <ng-container *ngIf="getCleanRole(editingUser.role) === 'RENEWER' && editAssignmentMode === 'customer'">
                  <div class="d-flex align-items-center justify-content-between mb-2">
                    <div class="edit-section-title mb-0">
                      <i class="bi bi-people-fill text-warning me-2"></i>Assigned Customers
                    </div>
                    <span class="badge bg-warning-subtle text-dark border border-warning-subtle rounded-pill" style="font-size: 0.72rem;">
                      {{ editSelectedCustomers.length }} selected
                    </span>
                  </div>
                  <div class="edit-search-wrapper mb-2">
                    <i class="bi bi-search edit-search-icon"></i>
                    <input type="text" class="edit-search-input" placeholder="Search customers..." [(ngModel)]="editCustomerSearchTerm">
                  </div>
                  <div class="edit-checklist-box" style="max-height: 162px;">
                    <div *ngIf="editLoadingCustomers" class="text-center py-3 text-muted small">
                      <div class="spinner-border spinner-border-sm text-primary me-1"></div> Loading customers...
                    </div>
                    <div *ngIf="!editLoadingCustomers && editAvailableCustomers.length === 0" class="text-center py-3 text-muted small">
                      Select a branch on the left to load customers.
                    </div>
                    <ng-container *ngIf="!editLoadingCustomers && editAvailableCustomers.length > 0">
                      <label class="edit-check-item edit-check-all" for="editSelectAllCustomers">
                        <input class="form-check-input m-0" type="checkbox" id="editSelectAllCustomers"
                               [checked]="editAllCustomersSelected" (change)="toggleEditAllCustomers($event)">
                        <span class="fw-semibold text-dark">All Customers</span>
                      </label>
                      <label class="edit-check-item" *ngFor="let cust of editFilteredCustomers; let i = index" [for]="'edit_cust_' + i">
                        <input class="form-check-input m-0" type="checkbox" [id]="'edit_cust_' + i"
                               [checked]="editSelectedCustomers.includes(cust)" (change)="toggleEditCustomer(cust, $event)">
                        <span>{{ cust }}</span>
                      </label>
                    </ng-container>
                  </div>
                </ng-container>
              </div>
            </div>

            <!-- Assigned Relationship Managers (RM role only) -->
            <div class="col-12 col-md-6" *ngIf="getCleanRole(editingUser.role) === 'RM'">
              <div class="edit-section-card h-100">
                <div class="d-flex align-items-center justify-content-between mb-2">
                  <div class="edit-section-title mb-0">
                    <i class="bi bi-person-badge text-primary me-2"></i>Assigned RM Names
                  </div>
                  <span class="badge bg-primary-subtle text-primary border border-primary-subtle rounded-pill" style="font-size: 0.72rem;">
                    {{ editSelectedRms.length === 0 ? 'All RMs' : editSelectedRms.length + ' selected' }}
                  </span>
                </div>
                <div class="edit-search-wrapper mb-2">
                  <i class="bi bi-search edit-search-icon"></i>
                  <input type="text" class="edit-search-input" placeholder="Search RM names..." [(ngModel)]="editRmSearchTerm">
                </div>
                <div class="edit-checklist-box" style="max-height: 162px;">
                  <div *ngIf="editLoadingRms" class="text-center py-3 text-muted small">
                    <div class="spinner-border spinner-border-sm text-primary me-1"></div> Loading RMs...
                  </div>
                  <div *ngIf="!editLoadingRms && editAvailableRms.length === 0" class="text-center py-3 text-muted small">
                    Select a branch to view RM names.
                  </div>
                  <ng-container *ngIf="!editLoadingRms && editAvailableRms.length > 0">
                    <label class="edit-check-item edit-check-all" for="editSelectAllRms">
                      <input class="form-check-input m-0" type="checkbox" id="editSelectAllRms"
                             [checked]="editAllRmsSelected" (change)="toggleEditAllRms($event)">
                      <span class="fw-semibold text-dark">All Relationship Managers</span>
                    </label>
                    <label class="edit-check-item" *ngFor="let rm of editFilteredRms; let i = index" [for]="'edit_rm_' + i">
                      <input class="form-check-input m-0" type="checkbox" [id]="'edit_rm_' + i"
                             [checked]="editSelectedRms.includes(rm)" (change)="toggleEditRm(rm, $event)">
                      <span>{{ rm }}</span>
                    </label>
                  </ng-container>
                </div>
              </div>
            </div>
          </div>

          <!-- Assigned Premium Range (Renewer only) -->
          <div class="edit-section-card mb-3" *ngIf="getCleanRole(editingUser.role) === 'RENEWER'">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <div class="edit-section-title mb-0">
                <i class="bi bi-currency-rupee text-success me-2"></i>Assigned Premium Range
              </div>
              <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill" style="font-size: 0.72rem;">
                {{ editAllPremiumRangesSelected || editSelectedPremiumRanges.length === 0 ? 'All Ranges' : editSelectedPremiumRanges.length + ' selected' }}
              </span>
            </div>
            <div class="d-flex flex-wrap gap-3 align-items-center">
              <label class="d-inline-flex align-items-center gap-2 mb-0 fw-semibold text-dark" style="cursor: pointer; font-size: 0.86rem;" for="editPremiumAll">
                <input class="form-check-input m-0" type="checkbox" id="editPremiumAll"
                       [checked]="editAllPremiumRangesSelected" (change)="toggleEditAllPremiumRanges($event)">
                All Ranges
              </label>
              <label class="d-inline-flex align-items-center gap-2 mb-0 text-secondary" style="cursor: pointer; font-size: 0.86rem;" *ngFor="let range of availablePremiumRanges; let i = index" [for]="'edit_prem_' + i">
                <input class="form-check-input m-0" type="checkbox" [id]="'edit_prem_' + i"
                       [checked]="editSelectedPremiumRanges.includes(range)" (change)="toggleEditPremiumRange(range, $event)">
                {{ range }}
              </label>
            </div>
          </div>

          <!-- Assigned POSP Names (POSP role only) -->
          <div class="edit-section-card mb-3" *ngIf="getCleanRole(editingUser.role) === 'POSP'">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <div class="edit-section-title mb-0">
                <i class="bi bi-person-vcard text-primary me-2"></i>Assigned POSP Names
              </div>
              <span class="badge bg-primary-subtle text-primary border border-primary-subtle rounded-pill" style="font-size: 0.72rem;">
                {{ editSelectedPosps.length === 0 ? 'All POSPs' : editSelectedPosps.length + ' selected' }}
              </span>
            </div>
            <div class="edit-search-wrapper mb-2">
              <i class="bi bi-search edit-search-icon"></i>
              <input type="text" class="edit-search-input" placeholder="Search POSP names..." [(ngModel)]="editPospSearchTerm">
            </div>
            <div class="edit-checklist-box" style="max-height: 170px;">
              <label class="edit-check-item edit-check-all" for="editSelectAllPosps">
                <input class="form-check-input m-0" type="checkbox" id="editSelectAllPosps"
                       [checked]="editAllPospsSelected" (change)="toggleEditAllPosps($event)">
                <span class="fw-semibold text-dark">All POSP Names</span>
              </label>
              <label class="edit-check-item" *ngFor="let posp of editFilteredPosps; let i = index" [for]="'edit_posp_' + i">
                <input class="form-check-input m-0" type="checkbox" [id]="'edit_posp_' + i"
                       [checked]="editSelectedPosps.includes(posp)" (change)="toggleEditPosp(posp, $event)">
                <span>{{ posp }}</span>
              </label>
            </div>
          </div>

          <!-- Section 3: Reset Password (Optional) -->
          <div class="edit-section-card">
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-1 mb-2">
              <div class="edit-section-title mb-0">
                <i class="bi bi-key-fill text-warning me-2"></i>Reset Password
              </div>
              <span class="text-muted" style="font-size: 0.76rem;">Optional — leave blank to keep current password</span>
            </div>
            <div class="row g-3">
              <div class="col-12 col-md-6">
                <label class="edit-field-label">New Password</label>
                <div class="input-group edit-input-group">
                  <span class="input-group-text"><i class="bi bi-lock"></i></span>
                  <input [type]="showEditPassword ? 'text' : 'password'" class="form-control" [(ngModel)]="editNewPassword" placeholder="Enter new password" autocomplete="new-password">
                  <button type="button" class="btn btn-outline-secondary edit-eye-btn" (click)="showEditPassword = !showEditPassword" [title]="showEditPassword ? 'Hide password' : 'Show password'">
                    <i class="bi" [ngClass]="showEditPassword ? 'bi-eye-slash' : 'bi-eye'"></i>
                  </button>
                </div>
              </div>
              <div class="col-12 col-md-6">
                <label class="edit-field-label">Confirm New Password</label>
                <div class="input-group edit-input-group">
                  <span class="input-group-text"><i class="bi bi-shield-lock"></i></span>
                  <input [type]="showEditConfirmPassword ? 'text' : 'password'" class="form-control" [(ngModel)]="editConfirmPassword" placeholder="Re-enter new password" autocomplete="new-password">
                  <button type="button" class="btn btn-outline-secondary edit-eye-btn" (click)="showEditConfirmPassword = !showEditConfirmPassword" [title]="showEditConfirmPassword ? 'Hide password' : 'Show password'">
                    <i class="bi" [ngClass]="showEditConfirmPassword ? 'bi-eye-slash' : 'bi-eye'"></i>
                  </button>
                </div>
              </div>
            </div>
            <div *ngIf="(editNewPassword || editConfirmPassword) && editNewPassword !== editConfirmPassword" class="text-danger small mt-2 d-flex align-items-center gap-1">
              <i class="bi bi-exclamation-circle-fill"></i> Passwords do not match.
            </div>
            <div *ngIf="editNewPassword && editNewPassword.trim().length > 0 && editNewPassword.trim().length < 4" class="text-warning small mt-2 d-flex align-items-center gap-1" style="color: #b45309 !important;">
              <i class="bi bi-info-circle-fill"></i> Password must be at least 4 characters long.
            </div>
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="edit-modal-footer d-flex align-items-center justify-content-end gap-2 px-4 py-3">
          <button type="button" class="btn btn-light border px-4 py-2 rounded-3 fw-medium text-secondary" (click)="cancelEditUser()">
            Cancel
          </button>
          <button type="button" class="btn edit-save-btn px-4 py-2 rounded-3 fw-semibold" (click)="saveEditUser()" [disabled]="editSaving">
            <span *ngIf="!editSaving"><i class="bi bi-check2-circle me-1"></i> Save Changes</span>
            <span *ngIf="editSaving" class="spinner-border spinner-border-sm"></span>
          </button>
        </div>
      </div>
    </div>

    <!-- Edit Client Portal Account Modal -->
    <div class="modal-overlay" *ngIf="editingClientAccount" style="z-index: 1060;" (click)="cancelEditClientAccount()">
      <div class="custom-modal-content edit-user-modal" style="max-width: 560px;" (click)="$event.stopPropagation()">
        <div class="edit-modal-header d-flex align-items-center justify-content-between px-4 py-3">
          <div>
            <h5 class="mb-0 fw-bold text-dark"><i class="bi bi-globe2 text-primary me-2"></i>Edit Client Portal Login</h5>
            <small class="text-muted">Customer Code: <strong class="font-monospace">{{ editingClientAccount.customerCode }}</strong></small>
          </div>
          <button type="button" class="edit-modal-close-btn" (click)="cancelEditClientAccount()">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
        <div class="edit-modal-body px-4 py-3">
          <div class="row g-3">
            <div class="col-12">
              <label class="cp-field-label">Client / Company Name</label>
              <input type="text" class="cp-input" [(ngModel)]="editClientForm.clientName">
            </div>
            <div class="col-12 col-md-6">
              <label class="cp-field-label">Login ID</label>
              <input type="text" class="cp-input font-monospace" [(ngModel)]="editClientForm.loginId">
            </div>
            <div class="col-12 col-md-6">
              <label class="cp-field-label">Customer Code</label>
              <input type="text" class="cp-input font-monospace" [(ngModel)]="editClientForm.customerCode">
            </div>
            <div class="col-12">
              <label class="cp-field-label">Client Email</label>
              <input type="email" class="cp-input" [(ngModel)]="editClientForm.email">
            </div>
            <div class="col-12">
              <div class="edit-section-card mt-1">
                <div class="d-flex align-items-center justify-content-between mb-2">
                  <span class="edit-section-title mb-0"><i class="bi bi-key-fill text-warning me-2"></i>Reset Client Password</span>
                  <button type="button" class="cp-auto-btn" (click)="generateEditClientPassword()">
                    <i class="bi bi-stars"></i> Generate
                  </button>
                </div>
                <div class="row g-2">
                  <div class="col-12 col-md-6">
                    <label class="cp-field-label">New Password</label>
                    <input [type]="showEditClientPassword ? 'text' : 'password'" class="cp-input font-monospace"
                           [(ngModel)]="editClientForm.newPassword" placeholder="Leave blank to keep current">
                  </div>
                  <div class="col-12 col-md-6">
                    <label class="cp-field-label">Confirm Password</label>
                    <div class="cp-password-box" style="height: 38px;">
                      <input [type]="showEditClientPassword ? 'text' : 'password'" class="cp-password-input font-monospace"
                             [(ngModel)]="editClientForm.confirmPassword" placeholder="Confirm password">
                      <button type="button" class="cp-pwd-icon-btn" (click)="showEditClientPassword = !showEditClientPassword">
                        <i class="bi" [ngClass]="showEditClientPassword ? 'bi-eye-slash' : 'bi-eye'"></i>
                      </button>
                    </div>
                  </div>
                </div>
                <div *ngIf="(editClientForm.newPassword || editClientForm.confirmPassword) && editClientForm.newPassword !== editClientForm.confirmPassword" class="text-danger small mt-2">
                  Passwords do not match.
                </div>
              </div>
            </div>
          </div>
          <div *ngIf="editClientError" class="cp-error-box mt-3">{{ editClientError }}</div>
        </div>
        <div class="edit-modal-footer d-flex align-items-center justify-content-end gap-2 px-4 py-3">
          <button type="button" class="btn btn-light border px-4 py-2 rounded-3" (click)="cancelEditClientAccount()">Cancel</button>
          <button type="button" class="btn edit-save-btn px-4 py-2 rounded-3 fw-semibold" (click)="saveEditClientAccount()" [disabled]="savingEditClient">
            <span *ngIf="!savingEditClient"><i class="bi bi-check2-circle me-1"></i> Save Changes</span>
            <span *ngIf="savingEditClient" class="spinner-border spinner-border-sm"></span>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .user-mgmt-container {
      padding: 40px 20px;
      background-color: #f8f9fa;
      min-height: calc(100vh - 56px); /* Adjust for navbar */
      display: flex;
      justify-content: center;
      align-items: flex-start;
    }
    
    .mgmt-card {
      background: white;
      border-radius: 16px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.05);
      width: 100%;
      max-width: 600px;
      overflow: hidden;
      border: 1px solid rgba(0,0,0,0.05);
      transition: max-width 0.25s ease;
    }
    .mgmt-card.mgmt-card-wide {
      max-width: 1120px;
    }

    /* ===== Polished Client Portal Logins Workspace ===== */
    .cp-workspace {
      padding: 20px 28px 28px !important;
    }
    .cp-split-card,
    .cp-table-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
    }
    .cp-split-header {
      padding: 16px 20px;
      border-bottom: 1px solid #f1f5f9;
      background: linear-gradient(180deg, #fafcff 0%, #ffffff 100%);
    }
    .cp-header-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: #eff6ff;
      color: #2563eb;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.15rem;
      flex-shrink: 0;
    }
    .cp-split-body {
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    }
    @media (max-width: 991px) {
      .cp-split-body {
        grid-template-columns: 1fr;
      }
    }
    .cp-picker-pane {
      padding: 18px 20px;
      background: #f8fafc;
      border-right: 1px solid #e2e8f0;
      min-width: 0;
    }
    @media (max-width: 991px) {
      .cp-picker-pane {
        border-right: none;
        border-bottom: 1px solid #e2e8f0;
      }
    }
    .cp-form-pane {
      padding: 18px 22px;
      background: #ffffff;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .cp-pane-label {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.76rem;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 12px;
    }
    .cp-step-num {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #2563eb;
      color: #ffffff;
      font-size: 0.7rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .cp-search-pill {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 0 12px;
      height: 38px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .cp-search-pill:focus-within {
      border-color: #2563eb;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
    }
    .cp-search-pill-sm {
      height: 36px;
      border-radius: 999px;
      padding: 0 14px;
    }
    .cp-search-input {
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
      background: transparent;
      width: 100%;
      font-size: 0.85rem;
      color: #1e293b;
      padding: 0;
    }
    .cp-search-clear {
      border: none;
      background: transparent;
      color: #94a3b8;
      padding: 0;
      line-height: 1;
      cursor: pointer;
    }
    .cp-search-clear:hover { color: #475569; }
    .cp-customer-list {
      max-height: 332px;
      overflow-y: auto;
      overflow-x: hidden;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
    }
    .cp-customer-list::-webkit-scrollbar { width: 6px; }
    .cp-customer-list::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 999px; }
    .cp-list-empty {
      padding: 36px 16px;
      text-align: center;
      color: #64748b;
      font-size: 0.84rem;
    }
    .cp-customer-row {
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 11px 12px;
      border-bottom: 1px solid #f1f5f9;
      cursor: pointer;
      transition: background-color 0.14s ease;
      min-width: 0;
    }
    .cp-customer-row:last-child { border-bottom: none; }
    .cp-customer-row:hover { background: #f8fafc; }
    .cp-customer-row.selected {
      background: #eff6ff;
      box-shadow: inset 3px 0 0 #2563eb;
    }
    .cp-avatar {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      background: #eef2ff;
      color: #3730a3;
      font-size: 0.76rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .cp-avatar.selected {
      background: #2563eb;
      color: #ffffff;
    }
    .cp-avatar-sm {
      width: 32px;
      height: 32px;
      font-size: 0.72rem;
    }
    .cp-customer-meta {
      flex: 1;
      min-width: 0;
    }
    .cp-customer-name {
      font-size: 0.87rem;
      font-weight: 600;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .cp-customer-tags {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
      margin-top: 3px;
    }
    .cp-code-chip {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.71rem;
      font-weight: 600;
      color: #1d4ed8;
      background: #eff6ff;
      border: 1px solid #dbeafe;
      border-radius: 6px;
      padding: 1px 6px;
    }
    .cp-policy-chip {
      font-size: 0.71rem;
      font-weight: 600;
      color: #475569;
      background: #f1f5f9;
      border-radius: 6px;
      padding: 1px 7px;
    }
    .cp-policy-chip-blue {
      font-size: 0.76rem;
      font-weight: 600;
      color: #0369a1;
      background: #e0f2fe;
      border-radius: 999px;
      padding: 3px 10px;
    }
    .cp-has-login-chip {
      font-size: 0.69rem;
      font-weight: 600;
      color: #15803d;
      background: #dcfce7;
      border-radius: 6px;
      padding: 1px 6px;
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }
    .cp-customer-email {
      font-size: 0.75rem;
      color: #64748b;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 2px;
    }
    .cp-empty-selection {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 40px 20px;
      border: 1.5px dashed #cbd5e1;
      border-radius: 12px;
      background: #fafcff;
    }
    .cp-empty-icon {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      background: #eff6ff;
      color: #2563eb;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.4rem;
      margin-bottom: 12px;
    }
    .cp-selected-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 14px;
      background: #f0f6ff;
      border: 1px solid #cfe2ff;
      border-radius: 10px;
    }
    .cp-selected-badge-icon {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      background: #ffffff;
      color: #2563eb;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1rem;
      flex-shrink: 0;
      box-shadow: 0 1px 3px rgba(37, 99, 235, 0.12);
    }
    .cp-linked-pill {
      font-size: 0.72rem;
      font-weight: 600;
      background: #2563eb;
      color: #ffffff;
      border-radius: 999px;
      padding: 2px 9px;
    }
    .cp-link-btn {
      border: none;
      background: transparent;
      color: #2563eb;
      font-size: 0.8rem;
      font-weight: 600;
      padding: 4px 8px;
      border-radius: 6px;
      cursor: pointer;
    }
    .cp-link-btn:hover { background: rgba(37, 99, 235, 0.1); }
    .cp-field-label {
      display: block;
      font-size: 0.78rem;
      font-weight: 600;
      color: #334155;
      margin-bottom: 5px;
    }
    .cp-input {
      width: 100%;
      height: 38px;
      padding: 7px 12px;
      font-size: 0.87rem;
      color: #0f172a;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 9px;
      outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .cp-input:focus {
      border-color: #2563eb;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
    }
    .cp-password-box {
      display: flex;
      align-items: center;
      height: 40px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 9px;
      padding: 0 5px 0 12px;
      gap: 4px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .cp-password-box:focus-within {
      border-color: #2563eb;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
    }
    .cp-password-input {
      flex: 1;
      min-width: 0;
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
      background: transparent;
      font-size: 0.88rem;
      color: #0f172a;
      padding: 0;
    }
    .cp-pwd-icon-btn {
      border: none;
      background: transparent;
      color: #64748b;
      width: 30px;
      height: 30px;
      border-radius: 7px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .cp-pwd-icon-btn:hover { background: #f1f5f9; color: #0f172a; }
    .cp-auto-btn {
      border: none;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 0.77rem;
      font-weight: 600;
      padding: 5px 11px;
      border-radius: 7px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      transition: background-color 0.15s ease;
    }
    .cp-auto-btn:hover { background: #dbeafe; }
    .cp-error-box {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      font-size: 0.82rem;
      padding: 8px 12px;
      border-radius: 8px;
    }
    .cp-submit-btn {
      border: none;
      border-radius: 10px;
      padding: 10px 18px;
      font-size: 0.9rem;
      font-weight: 600;
      color: #ffffff;
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
      box-shadow: 0 3px 10px rgba(37, 99, 235, 0.22);
      cursor: pointer;
      transition: transform 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
    }
    .cp-submit-btn:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 6px 14px rgba(37, 99, 235, 0.28);
    }
    .cp-submit-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
      transform: none;
    }
    .cp-cred-banner {
      background: linear-gradient(135deg, #f0fdf4 0%, #eff6ff 100%);
      border: 1px solid #86efac;
      border-radius: 12px;
      padding: 14px 18px;
    }
    .cp-pill-success {
      font-size: 0.74rem;
      font-weight: 600;
      background: #16a34a;
      color: #ffffff;
      border-radius: 999px;
      padding: 2px 10px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .cp-cred-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 10px 18px;
      font-size: 0.83rem;
      color: #334155;
    }
    .cp-code-val {
      background: rgba(255, 255, 255, 0.85);
      border: 1px solid #e2e8f0;
      border-radius: 5px;
      padding: 1px 6px;
      font-weight: 600;
      color: #0f172a;
    }
    .cp-copy-btn {
      border: none;
      border-radius: 8px;
      padding: 7px 14px;
      font-size: 0.82rem;
      font-weight: 600;
      background: #2563eb;
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
    }
    .cp-copy-btn:hover { background: #1d4ed8; }
    .cp-icon-ghost-btn {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #64748b;
      width: 32px;
      height: 32px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .cp-icon-ghost-btn:hover { background: #f8fafc; color: #0f172a; }
    .cp-table-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 20px;
      border-bottom: 1px solid #f1f5f9;
      background: #fafcff;
    }
    .cp-table-icon {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      background: #eff6ff;
      color: #2563eb;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .cp-count-pill {
      font-size: 0.74rem;
      font-weight: 600;
      color: #2563eb;
      background: #eff6ff;
      border: 1px solid #dbeafe;
      border-radius: 999px;
      padding: 2px 10px;
    }
    .cp-refresh-pill {
      width: 36px;
      height: 36px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #475569;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .cp-refresh-pill:hover {
      border-color: #2563eb;
      color: #2563eb;
      background: #eff6ff;
    }
    .cp-table thead th {
      background: #f8fafc;
      color: #64748b;
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      padding-top: 11px;
      padding-bottom: 11px;
      border-bottom: 1px solid #e2e8f0;
    }
    .cp-table tbody td {
      padding-top: 12px;
      padding-bottom: 12px;
      font-size: 0.86rem;
      border-bottom: 1px solid #f1f5f9;
    }
    .cp-login-badge {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.8rem;
      font-weight: 600;
      color: #1e293b;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      border-radius: 7px;
      padding: 3px 9px;
    }
    
    .card-header {
      background: #fff;
      padding: 30px 30px 10px;
      border-bottom: none;
    }
    .card-header h3 { margin: 0; color: #2c3e50; font-weight: 700; display: flex; justify-content: center; align-items: center; gap: 10px; }
    .text-muted { color: #6c757d; margin-top: 5px; }

    .custom-switch-container {
      display: inline-flex;
      background-color: #f1f5f9;
      border: 1px solid #e2e8f0;
      border-radius: 999px;
      padding: 4px;
      margin-top: 10px;
      gap: 4px;
    }
    .switch-btn {
      background: transparent;
      border: none;
      outline: none !important;
      padding: 8px 18px;
      border-radius: 999px;
      color: #64748b;
      font-weight: 500;
      font-size: 0.9rem;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .switch-btn:hover {
      color: #2563eb;
    }
    .switch-btn:focus,
    .switch-btn:focus-visible {
      outline: none !important;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
    }
    .switch-btn.active {
      background-color: #ffffff;
      color: #2563eb;
      font-weight: 600;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
    }
    
    .card-body { padding: 30px; }
    .form-title { font-size: 1.1rem; color: #495057; margin-bottom: 25px; font-weight: 600; border-left: 4px solid #0d6efd; padding-left: 10px; }
    
    .form-grid { display: grid; gap: 20px; }
    .form-group label { display: block; margin-bottom: 8px; font-weight: 500; color: #495057; font-size: 0.95rem; }
    
    .input-group-text { background-color: #f8f9fa; border-color: #ced4da; color: #6c757d; }
    .form-control, .form-select {
      padding: 12px;
      border: 1px solid #ced4da;
      font-size: 1rem;
    }
    .form-control:focus, .form-select:focus {
      border-color: #86b7fe;
      box-shadow: 0 0 0 0.25rem rgba(13, 110, 253, 0.25);
    }
    
    .btn-primary {
      padding: 14px;
      font-weight: 600;
      border-radius: 8px;
      background: linear-gradient(45deg, #0d6efd, #0a58ca);
      border: none;
      transition: all 0.2s;
    }
    .btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(13, 110, 253, 0.25); }
    .btn-primary:disabled { opacity: 0.7; transform: none; }
    
    .alert { padding: 15px; border-radius: 8px; display: flex; align-items: center; gap: 10px; font-size: 0.95rem; }
    
    .modal-overlay {
      position: fixed; top: 0; left: 0; width: 100%; height: 100%;
      background: rgba(0,0,0,0.5); z-index: 1000;
      display: flex; justify-content: center; align-items: center;
    }
    .custom-modal-content {
      background: white; width: 90%; max-width: 600px;
      border-radius: 12px; box-shadow: 0 5px 15px rgba(0,0,0,0.3);
      padding: 0; display: flex; flex-direction: column; max-height: 80vh;
    }
    .modal-header { padding: 15px 20px; border-bottom: 1px solid #dee2e6; display: flex; justify-content: space-between; align-items: center; }
    .modal-body { padding: 20px; overflow-y: auto; }
    .modal-footer { padding: 15px 20px; border-top: 1px solid #dee2e6; text-align: right; }
    .btn-close { background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #aaa; }
    
    /* Modern Form UI */
    .modern-form-group { position: relative; }
    .modern-label { font-size: 0.9rem; font-weight: 600; color: #4b5563; margin-bottom: 0.5rem; }
    .modern-input-wrapper { position: relative; display: flex; align-items: center; }
    .modern-input-icon { position: absolute; left: 1rem; color: #6b7280; font-size: 1.1rem; z-index: 10; pointer-events: none; }
    .modern-select { padding-left: 2.75rem; border-radius: 10px; border: 1px solid #d1d5db; box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05); transition: border-color 0.2s, box-shadow 0.2s; min-height: 2.75rem; appearance: none; }
    .modern-select:focus { border-color: #6366f1; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.2); outline: none; }
    .modern-format-btn { color: #4f46e5; background-color: #e0e7ff; border: none; font-weight: 500; border-radius: 8px; transition: background-color 0.2s; }
    .modern-format-btn:hover { background-color: #c7d2fe; }
    .modern-file-dropzone { border: 2px dashed #d1d5db; border-radius: 12px; background-color: #f9fafb; transition: all 0.2s; position: relative; }
    .modern-file-dropzone:hover { border-color: #6366f1; background-color: #eff6ff; }
    .modern-file-dropzone.has-file { border-color: #10b981; border-style: solid; background-color: #ecfdf5; }
    .modern-file-dropzone.has-file i { color: #10b981 !important; }
    .modern-file-input { opacity: 0; position: absolute; width: 100%; height: 100%; top: 0; left: 0; cursor: pointer; z-index: 5; }
    .modern-submit-btn { background-color: #4f46e5; border: none; color: white; border-radius: 10px; padding: 0.75rem; font-weight: 600; box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.2); transition: all 0.2s; }
    .modern-submit-btn:hover:not(:disabled) { background-color: #4338ca; box-shadow: 0 10px 15px -3px rgba(79, 70, 229, 0.3); transform: translateY(-1px); }
    .cursor-pointer { cursor: pointer; }

    /* Modern System Users Modal */
    .users-list-modal {
      width: 96vw !important;
      max-width: 1120px !important;
      max-height: 90vh !important;
      border-radius: 16px !important;
      overflow: hidden;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25) !important;
      border: 1px solid #e2e8f0;
    }
    .users-toolbar-search {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 38px;
      padding: 0 14px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .users-toolbar-search:focus-within {
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
    }
    .users-toolbar-search-input {
      border: none;
      outline: none;
      background: transparent;
      width: 100%;
      font-size: 0.875rem;
      color: #1e293b;
      padding: 0;
    }
    .users-toolbar-select {
      width: 185px;
      height: 38px;
      padding: 6px 32px 6px 14px !important;
      font-size: 0.875rem !important;
      border-radius: 999px;
      border-color: #cbd5e1;
    }
    .modal-icon-circle {
      width: 40px; height: 40px; border-radius: 10px;
      display: flex; align-items: center; justify-content: center;
    }
    .user-avatar-circle {
      width: 34px; height: 34px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      font-size: 0.85rem; font-weight: 700; flex-shrink: 0;
    }
    .status-indicator-dot {
      width: 6px; height: 6px; border-radius: 50%; display: inline-block;
    }
    .user-modern-table {
      table-layout: fixed;
      width: 100%;
    }
    .user-modern-table thead th {
      position: sticky;
      top: 0;
      z-index: 2;
      background-color: #f8fafc;
      color: #475569;
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      padding: 12px 12px;
      border-bottom: 2px solid #e2e8f0;
    }
    .user-modern-table tbody td {
      padding: 12px 12px;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: middle;
      overflow-wrap: break-word;
    }
    .user-modern-table tbody tr:hover {
      background-color: #f8fafc;
    }
    .user-wrap-badge {
      white-space: normal !important;
      word-break: break-word;
      text-align: left;
      line-height: 1.35;
      max-width: 100%;
    }
    .btn-action {
      width: 32px; height: 32px; padding: 0;
      display: inline-flex; align-items: center; justify-content: center;
      border-radius: 8px; border: 1px solid #e2e8f0; background: #ffffff;
      transition: all 0.15s ease-in-out; font-size: 0.9rem;
    }
    .btn-action:hover {
      transform: translateY(-1px);
      box-shadow: 0 2px 5px rgba(0,0,0,0.08);
    }
    .btn-action-edit { color: #2563eb; border-color: #bfdbfe; }
    .btn-action-edit:hover { background-color: #eff6ff; border-color: #3b82f6; color: #1d4ed8; }
    .btn-action-deactivate { color: #d97706; border-color: #fde68a; }
    .btn-action-deactivate:hover { background-color: #fffbeb; border-color: #f59e0b; color: #b45309; }
    .btn-action-activate { color: #16a34a; border-color: #bbf7d0; }
    .btn-action-activate:hover { background-color: #f0fdf4; border-color: #22c55e; color: #15803d; }
    .btn-action-delete { color: #dc2626; border-color: #fecaca; }
    .btn-action-delete:hover { background-color: #fef2f2; border-color: #ef4444; color: #b91c1c; }

    /* Polished Edit User Modal */
    .edit-user-modal {
      width: 94vw !important;
      max-width: 580px !important;
      max-height: 90vh !important;
      border-radius: 16px !important;
      overflow: hidden;
      border: 1px solid #e2e8f0;
      box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.28) !important;
    }
    .edit-user-modal-wide {
      max-width: 780px !important;
    }
    .edit-modal-header {
      background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
      border-bottom: 1px solid #e2e8f0;
    }
    .edit-user-avatar {
      width: 42px; height: 42px; border-radius: 12px;
      display: flex; align-items: center; justify-content: center;
      font-size: 1.05rem; font-weight: 700; flex-shrink: 0;
      box-shadow: 0 4px 10px rgba(37, 99, 235, 0.2);
    }
    .edit-modal-close-btn {
      width: 34px; height: 34px; border-radius: 10px;
      border: 1px solid #e2e8f0; background: #ffffff; color: #64748b;
      display: inline-flex; align-items: center; justify-content: center;
      cursor: pointer; transition: all 0.15s ease;
    }
    .edit-modal-close-btn:hover {
      background: #fee2e2; border-color: #fecaca; color: #dc2626;
    }
    .edit-modal-body {
      background: #f8fafc;
      overflow-y: auto;
      flex: 1 1 auto;
    }
    .edit-section-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
    }
    .edit-section-title {
      font-size: 0.85rem;
      font-weight: 700;
      color: #1e293b;
      margin-bottom: 10px;
      display: flex;
      align-items: center;
    }
    .edit-field-label {
      display: block;
      font-size: 0.8rem;
      font-weight: 600;
      color: #475569;
      margin-bottom: 6px;
    }
    .edit-input-group .input-group-text {
      background: #f8fafc;
      border-color: #cbd5e1;
      color: #64748b;
      padding: 8px 12px;
    }
    .edit-input-group .form-control {
      padding: 9px 12px;
      font-size: 0.9rem;
      border-color: #cbd5e1;
    }
    .edit-search-wrapper {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 36px;
      padding: 0 11px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .edit-search-wrapper:focus-within {
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
    }
    .edit-search-icon {
      color: #64748b;
      font-size: 0.85rem;
      flex-shrink: 0;
    }
    .edit-search-input {
      border: none;
      outline: none;
      background: transparent;
      width: 100%;
      font-size: 0.85rem;
      color: #1e293b;
      padding: 0;
    }
    .edit-search-input::placeholder {
      color: #94a3b8;
    }
    .edit-eye-btn {
      border-color: #cbd5e1;
      background: #ffffff;
      color: #64748b;
      padding: 0 11px;
    }
    .edit-eye-btn:hover {
      background: #f1f5f9;
      color: #1e293b;
    }
    .edit-checklist-box {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      max-height: 200px;
      overflow-y: auto;
      background: #ffffff;
      padding: 4px;
    }
    .edit-check-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 10px;
      border-radius: 6px;
      font-size: 0.86rem;
      color: #334155;
      cursor: pointer;
      margin: 0;
      transition: background-color 0.12s ease;
    }
    .edit-check-item:hover {
      background: #f1f5f9;
    }
    .edit-check-all {
      border-bottom: 1px solid #e2e8f0;
      border-radius: 6px 6px 0 0;
      margin-bottom: 4px;
      padding-bottom: 8px;
      background: #f8fafc;
    }
    .edit-modal-footer {
      background: #ffffff;
      border-top: 1px solid #e2e8f0;
    }
    .edit-save-btn {
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
      color: #ffffff;
      border: none;
      box-shadow: 0 4px 10px rgba(37, 99, 235, 0.25);
      transition: all 0.15s ease;
    }
    .edit-save-btn:hover:not(:disabled) {
      background: linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%);
      color: #ffffff;
      transform: translateY(-1px);
    }

  `]
})
export class UserManagementComponent implements OnInit {
  newUser: any = { 
    username: '', 
    email: '',
    password: '', 
    role: 'RENEWER',
    assignedBranch: '',
    assignedProductType: '',
    assignedPremiumRange: '',
    assignedCustomers: '',
    assignedRm: '', assignedPosp: ''
  };
  confirmPassword = '';
  
  availableBranches: string[] = [];
  selectedBranches: string[] = [];
  
  get allBranchesSelected(): boolean {
    return this.availableBranches.length > 0 && this.selectedBranches.length === this.availableBranches.length;
  }
  
  message = '';
  success = false;
  loading = false;

  assignmentMode: 'product' | 'customer' = 'product';
  availableCustomers: string[] = [];
  selectedCustomers: string[] = [];
  loadingCustomers = false;
  customerSearchTerm = '';

  availableProductTypes = [
    'Engineering Policy', 'General', 'General Insurance', 'GMC', 'GPA', 'GTL', 'Health Insurance',
    'Home/Property Insurance', 'Life Insurance', 'Marine Insurance',
    'Miscellaneous Insurance', 'Motor Insurance', 'PA',
    'Professional Indemnity', 'Stock Broker Indemnity', 'Travel Insurance',
    'Workmen Compensation'
  ];
  selectedProductTypes: string[] = [];
  productTypeSearchTerm = '';

  get filteredProductTypes(): string[] {
    if (!this.productTypeSearchTerm.trim()) return this.availableProductTypes;
    return this.availableProductTypes.filter(t => t.toLowerCase().includes(this.productTypeSearchTerm.toLowerCase().trim()));
  }

  onRoleChange() {
    this.selectedProductTypes = [];
    this.selectedBranches = [];
    this.selectedPremiumRanges = [];
    this.selectedCustomers = [];
    this.selectedRms = [];
    this.selectedPosps = [];
    this.productTypeSearchTerm = '';
  }

  get allProductTypesSelected(): boolean {
    return this.selectedProductTypes.length === this.availableProductTypes.length;
  }

  toggleProductType(type: string, event: any) {
    if (event.target.checked) {
      if (!this.selectedProductTypes.includes(type)) {
        this.selectedProductTypes.push(type);
      }
    } else {
      this.selectedProductTypes = this.selectedProductTypes.filter(t => t !== type);
    }
  }

  toggleAllProductTypes(event: any) {
    if (event.target.checked) {
      this.selectedProductTypes = [...this.availableProductTypes];
    } else {
      this.selectedProductTypes = [];
    }
  }

  get allCustomersSelected(): boolean {
    return this.selectedCustomers.length > 0 && this.selectedCustomers.length === this.availableCustomers.length;
  }

  get filteredCustomers(): string[] {
    if (!this.customerSearchTerm) return this.availableCustomers;
    const term = this.customerSearchTerm.toLowerCase();
    return this.availableCustomers.filter(c => c.toLowerCase().includes(term));
  }

  toggleCustomer(cust: string, event: any) {
    if (event.target.checked) {
      if (!this.selectedCustomers.includes(cust)) {
        this.selectedCustomers.push(cust);
      }
    } else {
      this.selectedCustomers = this.selectedCustomers.filter(c => c !== cust);
    }
  }

  toggleAllCustomers(event: any) {
    if (event.target.checked) {
      this.selectedCustomers = [...this.availableCustomers];
    } else {
      this.selectedCustomers = [];
    }
  }

  toggleAllBranches(event: any) {
    if (event.target.checked) {
      this.selectedBranches = [...this.availableBranches];
    } else {
      this.selectedBranches = [];
    }
    this.onBranchChange();
  }

  toggleBranch(branch: string, event: any) {
    if (event.target.checked) {
      this.selectedBranches.push(branch);
    } else {
      this.selectedBranches = this.selectedBranches.filter(b => b !== branch);
    }
    this.onBranchChange();
  }

  onAssignmentModeChange() {
    this.loadRmNamesForBranch();
    this.loadCustomersForBranch();
  }

  onBranchChange() {
    this.loadRmNamesForBranch();
    this.loadCustomersForBranch();
  }

  loadRmNamesForBranch() {
    if (this.newUser.role === 'RM') {
      this.selectedRms = [];
      this.rmSearchTerm = '';
      
      if (this.selectedBranches.length === 0) {
        this.availableRmNames = [];
        this.newUser.assignedRm = '';
        return;
      }
      
      this.loadingRmNames = true;
      const joinedBranches = this.selectedBranches.join(',');
      this.apiService.getRmNames(joinedBranches).subscribe({
        next: (names) => {
          this.availableRmNames = names || [];
          this.selectedRms = [];
          this.loadingRmNames = false;
        },
        error: (err) => {
          console.error('Error fetching RM names:', err);
          this.availableRmNames = [];
          this.loadingRmNames = false;
        }
      });
    }
  }

  loadCustomersForBranch() {
    this.selectedCustomers = [];
    this.customerSearchTerm = '';

    if (this.selectedBranches.length === 0) {
      this.availableCustomers = [];
      this.newUser.assignedCustomers = '';
      return;
    }

    this.loadingCustomers = true;
    const joinedBranches = this.selectedBranches.join(',');
    this.apiService.getCustomersByBranch(joinedBranches).subscribe({
      next: (customers) => {
        this.availableCustomers = customers || [];
        this.selectedCustomers = [];
        this.loadingCustomers = false;
      },
      error: (err) => {
        console.error('Error fetching customers:', err);
        this.availableCustomers = [];
        this.loadingCustomers = false;
      }
    });
  }

  availablePremiumRanges = ['<50,000', '50,000-1,00,000', '>1,00,000'];
  selectedPremiumRanges: string[] = [];

  get allPremiumRangesSelected(): boolean {
    return this.selectedPremiumRanges.length === this.availablePremiumRanges.length;
  }

  togglePremiumRange(range: string, event: any) {
    if (event.target.checked) {
      if (!this.selectedPremiumRanges.includes(range)) {
        this.selectedPremiumRanges.push(range);
      }
    } else {
      this.selectedPremiumRanges = this.selectedPremiumRanges.filter(r => r !== range);
    }
  }

  toggleAllPremiumRanges(event: any) {
    if (event.target.checked) {
      this.selectedPremiumRanges = [...this.availablePremiumRanges];
    } else {
      this.selectedPremiumRanges = [];
    }
  }

  // User List
  availableRmNames: string[] = [];
  availablePospNames: string[] = [];
  selectedPosps: string[] = [];
  pospSearchTerm: string = '';
  selectedRms: string[] = [];
  loadingRmNames = false;
  rmSearchTerm = '';

  get allRmsSelected(): boolean {
    return this.selectedRms.length > 0 && this.selectedRms.length === this.availableRmNames.length;
  }

  get allPospsSelected(): boolean {
    return this.selectedPosps.length > 0 && this.selectedPosps.length === this.availablePospNames.length;
  }

  togglePosp(posp: string, event: any) {
    if (event.target.checked) {
      if (!this.selectedPosps.includes(posp)) {
        this.selectedPosps.push(posp);
      }
    } else {
      this.selectedPosps = this.selectedPosps.filter(p => p !== posp);
    }
  }

  toggleAllPosps(event: any) {
    if (event.target.checked) {
      this.selectedPosps = [...this.availablePospNames];
    } else {
      this.selectedPosps = [];
    }
  }

  get filteredPosps(): string[] {
    if (!this.pospSearchTerm) return this.availablePospNames;
    const term = this.pospSearchTerm.toLowerCase();
    return this.availablePospNames.filter(r => r.toLowerCase().includes(term));
  }

  get filteredRms(): string[] {
    if (!this.rmSearchTerm) return this.availableRmNames;
    const term = this.rmSearchTerm.toLowerCase();
    return this.availableRmNames.filter(r => r.toLowerCase().includes(term));
  }

  toggleRm(rm: string, event: any) {
    if (event.target.checked) {
      if (!this.selectedRms.includes(rm)) {
        this.selectedRms.push(rm);
      }
    } else {
      this.selectedRms = this.selectedRms.filter(r => r !== rm);
    }
  }

  toggleAllRms(event: any) {
    if (event.target.checked) {
      this.selectedRms = [...this.availableRmNames];
    } else {
      this.selectedRms = [];
    }
  }

  // User List State
  showUserList = false;
  users: any[] = [];
  loadingUsers = false;
  userSearchTerm: string = '';
  userRoleFilter: string = '';

  get filteredUsers(): any[] {
    if (!this.users) return [];
    return this.users.filter(u => {
      if (this.userRoleFilter && this.getCleanRole(u.role).toUpperCase() !== this.userRoleFilter.toUpperCase()) {
        return false;
      }
      if (this.userSearchTerm && this.userSearchTerm.trim()) {
        const q = this.userSearchTerm.toLowerCase().trim();
        const usernameMatch = (u.username || '').toLowerCase().includes(q);
        const emailMatch = (u.email || '').toLowerCase().includes(q);
        const roleMatch = (u.role || '').toLowerCase().includes(q);
        const branchMatch = (u.assignedBranch || '').toLowerCase().includes(q);
        const productMatch = (u.assignedProductType || '').toLowerCase().includes(q);
        const customerMatch = (u.assignedCustomers || '').toLowerCase().includes(q);
        const pospMatch = (u.assignedPosp || '').toLowerCase().includes(q);
        const rmMatch = (u.assignedRm || '').toLowerCase().includes(q);
        return usernameMatch || emailMatch || roleMatch || branchMatch || productMatch || customerMatch || pospMatch || rmMatch;
      }
      return true;
    });
  }

  // Tabs
  activeTab: 'add-user' | 'bulk-assign' | 'client-portal' = 'add-user';

  // Client Portal Logins State
  clientAccounts: any[] = [];
  loadingClientAccounts = false;
  clientAccountSearchTerm = '';
  clientCustomerQuery = '';
  clientCustomerResults: any[] = [];
  searchingClientCustomers = false;
  private clientCustomerSearchTimer: any = null;
  selectedClientCustomer: any = null;
  newClientAccount: any = {
    customerCode: '',
    clientName: '',
    email: '',
    phone: '',
    loginId: '',
    password: ''
  };
  showNewClientPassword = true;
  creatingClientAccount = false;
  clientPortalError = '';
  lastGeneratedCredentials: any = null;
  credentialsCopied = false;

  editingClientAccount: any = null;
  editClientForm: any = {
    loginId: '',
    customerCode: '',
    clientName: '',
    email: '',
    newPassword: '',
    confirmPassword: ''
  };
  showEditClientPassword = false;
  savingEditClient = false;
  editClientError = '';

  get filteredClientAccounts(): any[] {
    if (!this.clientAccounts) return [];
    const q = (this.clientAccountSearchTerm || '').trim().toLowerCase();
    if (!q) return this.clientAccounts;
    return this.clientAccounts.filter(a =>
      (a.clientName || '').toLowerCase().includes(q) ||
      (a.customerCode || '').toLowerCase().includes(q) ||
      (a.loginId || '').toLowerCase().includes(q) ||
      (a.email || '').toLowerCase().includes(q)
    );
  }

  openClientPortalTab() {
    this.activeTab = 'client-portal';
    this.loadClientAccounts();
    if (this.clientCustomerResults.length === 0) {
      this.searchClientCustomers();
    }
  }

  loadClientAccounts() {
    this.loadingClientAccounts = true;
    this.apiService.getClientAccounts().subscribe({
      next: (data) => {
        this.clientAccounts = data || [];
        this.loadingClientAccounts = false;
      },
      error: (err) => {
        console.error('Failed to load client portal accounts:', err);
        this.loadingClientAccounts = false;
      }
    });
  }

  onClientCustomerSearchInput() {
    if (this.clientCustomerSearchTimer) {
      clearTimeout(this.clientCustomerSearchTimer);
    }
    this.clientCustomerSearchTimer = setTimeout(() => {
      this.searchClientCustomers();
    }, 300);
  }

  searchClientCustomers() {
    this.searchingClientCustomers = true;
    this.apiService.searchCustomersForClientPortal(this.clientCustomerQuery).subscribe({
      next: (rows) => {
        this.clientCustomerResults = rows || [];
        this.searchingClientCustomers = false;
      },
      error: (err) => {
        console.error('Error searching customers:', err);
        this.clientCustomerResults = [];
        this.searchingClientCustomers = false;
      }
    });
  }

  selectCustomerForClientPortal(cust: any) {
    this.selectedClientCustomer = cust;
    this.clientPortalError = '';
    const baseCode = (cust.customerCode || '').trim().toUpperCase();
    const existingCount = (cust.existingLoginIds || []).length;
    const suggestedLogin = existingCount > 0 ? `${baseCode}_${existingCount + 1}` : baseCode;

    this.newClientAccount = {
      customerCode: baseCode,
      clientName: cust.clientName || baseCode,
      email: cust.email || '',
      phone: cust.phone || '',
      loginId: suggestedLogin,
      password: this.buildReadablePassword()
    };
    this.showNewClientPassword = true;
  }

  clearSelectedClientCustomer() {
    this.selectedClientCustomer = null;
    this.clientPortalError = '';
    this.newClientAccount = { customerCode: '', clientName: '', email: '', phone: '', loginId: '', password: '' };
  }

  generateRandomClientPassword() {
    this.newClientAccount.password = this.buildReadablePassword();
    this.showNewClientPassword = true;
  }

  generateEditClientPassword() {
    const pwd = this.buildReadablePassword();
    this.editClientForm.newPassword = pwd;
    this.editClientForm.confirmPassword = pwd;
    this.showEditClientPassword = true;
  }

  private buildReadablePassword(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `SI@${suffix}`;
  }

  getClientInitials(name: string): string {
    if (!name || !name.trim()) return 'CL';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  createClientPortalAccount() {
    this.clientPortalError = '';
    const loginId = (this.newClientAccount.loginId || '').trim();
    const password = (this.newClientAccount.password || '').trim();
    const customerCode = (this.newClientAccount.customerCode || '').trim().toUpperCase();

    if (!customerCode || !loginId || !password) {
      this.clientPortalError = 'Customer Code, Login ID, and Password are required.';
      return;
    }
    if (password.length < 6) {
      this.clientPortalError = 'Password must be at least 6 characters long.';
      return;
    }

    this.creatingClientAccount = true;
    this.apiService.createClientAccount({
      customerCode,
      loginId,
      password,
      clientName: (this.newClientAccount.clientName || '').trim(),
      email: (this.newClientAccount.email || '').trim(),
      phone: (this.newClientAccount.phone || '').trim()
    }).subscribe({
      next: (res) => {
        this.creatingClientAccount = false;
        this.credentialsCopied = false;
        this.lastGeneratedCredentials = {
          portalUrl: res?.portalUrl || 'https://client.shareindiainsurance.com',
          clientName: res?.account?.clientName || this.newClientAccount.clientName,
          customerCode: res?.account?.customerCode || customerCode,
          loginId: res?.account?.loginId || loginId,
          password,
          policyCount: res?.account?.policyCount
        };
        this.clearSelectedClientCustomer();
        this.loadClientAccounts();
        this.searchClientCustomers();
      },
      error: (err) => {
        this.creatingClientAccount = false;
        this.clientPortalError = err?.error?.message || 'Failed to generate client portal login.';
      }
    });
  }

  copyClientCredentials(creds: any) {
    if (!creds) return;
    const text =
      `Share India Insurance - Client Portal Access\n` +
      `Portal URL: ${creds.portalUrl}\n` +
      `Client: ${creds.clientName} (${creds.customerCode})\n` +
      `Login ID: ${creds.loginId}\n` +
      `Password: ${creds.password}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        this.credentialsCopied = true;
        setTimeout(() => (this.credentialsCopied = false), 3000);
      });
    }
  }

  openEditClientAccount(acc: any) {
    this.editingClientAccount = acc;
    this.editClientError = '';
    this.showEditClientPassword = false;
    this.editClientForm = {
      loginId: acc.loginId || '',
      customerCode: acc.customerCode || '',
      clientName: acc.clientName || '',
      email: acc.email || '',
      newPassword: '',
      confirmPassword: ''
    };
  }

  cancelEditClientAccount() {
    this.editingClientAccount = null;
    this.editClientError = '';
  }

  saveEditClientAccount() {
    if (!this.editingClientAccount) return;
    this.editClientError = '';
    const newPwd = (this.editClientForm.newPassword || '').trim();
    const confPwd = (this.editClientForm.confirmPassword || '').trim();
    if (newPwd || confPwd) {
      if (newPwd !== confPwd) {
        this.editClientError = 'Passwords do not match.';
        return;
      }
      if (newPwd.length < 6) {
        this.editClientError = 'New password must be at least 6 characters long.';
        return;
      }
    }

    const payload: any = {
      loginId: (this.editClientForm.loginId || '').trim(),
      customerCode: (this.editClientForm.customerCode || '').trim().toUpperCase(),
      clientName: (this.editClientForm.clientName || '').trim(),
      email: (this.editClientForm.email || '').trim()
    };
    if (newPwd) {
      payload.password = newPwd;
    }

    this.savingEditClient = true;
    this.apiService.updateClientAccount(this.editingClientAccount.id, payload).subscribe({
      next: (res) => {
        this.savingEditClient = false;
        if (newPwd) {
          this.credentialsCopied = false;
          this.lastGeneratedCredentials = {
            portalUrl: res?.account?.portalUrl || 'https://client.shareindiainsurance.com',
            clientName: res?.account?.clientName || payload.clientName,
            customerCode: res?.account?.customerCode || payload.customerCode,
            loginId: res?.account?.loginId || payload.loginId,
            password: newPwd,
            policyCount: res?.account?.policyCount
          };
        }
        this.editingClientAccount = null;
        this.loadClientAccounts();
      },
      error: (err) => {
        this.savingEditClient = false;
        this.editClientError = err?.error?.message || 'Failed to update client account.';
      }
    });
  }

  async toggleClientAccountStatus(acc: any) {
    const action = acc.active ? 'deactivate' : 'activate';
    if (await this.notificationService.confirmAction(`Are you sure you want to ${action} client portal access for ${acc.clientName} (${acc.loginId})?`)) {
      this.apiService.toggleClientAccount(acc.id).subscribe({
        next: () => this.loadClientAccounts(),
        error: () => this.notificationService.showErrorModal('Failed to update client account status.')
      });
    }
  }

  async deleteClientAccountConfirm(acc: any) {
    if (await this.notificationService.confirmAction(`Delete client portal login "${acc.loginId}" for ${acc.clientName}? Their policies will remain untouched, only portal access is removed.`)) {
      this.apiService.deleteClientAccount(acc.id).subscribe({
        next: () => {
          this.loadClientAccounts();
          this.searchClientCustomers();
        },
        error: () => this.notificationService.showErrorModal('Failed to delete client portal login.')
      });
    }
  }

  // Excel Bulk Assign State
  uploadSelectedRenewer: string = '';
  uploadSelectedBranch: string = '';
  selectedExcelFile: File | null = null;
  uploadingExcel = false;
  uploadMessage = '';
  uploadSuccess = false;

  constructor(
    private authService: AuthService,
    private apiService: ApiService,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.extractBranches();
    this.apiService.getPospNames().subscribe(names => this.availablePospNames = names);
    this.loadUsers();
  }

  getRenewerUsers() {
    return this.users.filter(u => u.role && u.role.includes('RENEWER'));
  }

  onExcelFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      this.selectedExcelFile = file;
    }
  }

  downloadFormatExcel() {
    this.apiService.downloadFormat().subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Format.xlsx';
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => {
        this.notificationService.showErrorModal('Failed to download Format.xlsx');
      }
    });
  }

  uploadExcelAndAssign() {
    if (!this.selectedExcelFile || !this.uploadSelectedRenewer || !this.uploadSelectedBranch) return;
    
    this.uploadingExcel = true;
    this.uploadMessage = '';
    
    this.apiService.uploadAssignPolicies(this.selectedExcelFile, this.uploadSelectedRenewer, this.uploadSelectedBranch).subscribe({
      next: (res) => {
        this.uploadingExcel = false;
        this.uploadSuccess = true;
        this.uploadMessage = 'Policies successfully uploaded and assigned!';
        this.selectedExcelFile = null;
        this.uploadSelectedRenewer = '';
        this.uploadSelectedBranch = '';
      },
      error: (err) => {
        this.uploadingExcel = false;
        this.uploadSuccess = false;
        this.uploadMessage = err.error?.error || 'Failed to upload and assign policies.';
      }
    });
  }

  extractBranches() {
    this.apiService.getBranches().subscribe(branches => {
      this.availableBranches = branches;
    });
  }

  openUserList() {
    this.userSearchTerm = '';
    this.userRoleFilter = '';
    this.showUserList = true;
    this.loadUsers();
  }

  editingUser: any = null;
  editEmail: string = '';
  editSelectedBranches: string[] = [];
  editSelectedProductTypes: string[] = [];
  editProductTypeSearchTerm: string = '';
  editAssignmentMode: 'product' | 'customer' = 'product';
  editAvailableCustomers: string[] = [];
  editSelectedCustomers: string[] = [];
  editCustomerSearchTerm: string = '';
  editLoadingCustomers: boolean = false;
  editSelectedPremiumRanges: string[] = [];
  editAvailableRms: string[] = [];
  editSelectedRms: string[] = [];
  editRmSearchTerm: string = '';
  editLoadingRms: boolean = false;
  editSelectedPosps: string[] = [];
  editPospSearchTerm: string = '';
  editNewPassword: string = '';
  editConfirmPassword: string = '';
  showEditPassword: boolean = false;
  showEditConfirmPassword: boolean = false;
  editSaving: boolean = false;

  getCleanRole(role: string): string {
    if (!role) return '';
    return role.replace('ROLE_', '');
  }

  get editFilteredProductTypes(): string[] {
    if (!this.editProductTypeSearchTerm.trim()) return this.availableProductTypes;
    return this.availableProductTypes.filter(t => t.toLowerCase().includes(this.editProductTypeSearchTerm.toLowerCase().trim()));
  }

  get editAllBranchesSelected(): boolean {
    return this.availableBranches.length > 0 && this.editSelectedBranches.length === this.availableBranches.length;
  }

  toggleEditBranch(branch: string, event: any) {
    if (event.target.checked) {
      if (!this.editSelectedBranches.includes(branch)) this.editSelectedBranches.push(branch);
    } else {
      this.editSelectedBranches = this.editSelectedBranches.filter(b => b !== branch);
    }
    this.onEditBranchesChanged();
  }

  toggleEditAllBranches(event: any) {
    if (event.target.checked) {
      this.editSelectedBranches = [...this.availableBranches];
    } else {
      this.editSelectedBranches = [];
    }
    this.onEditBranchesChanged();
  }

  onEditBranchesChanged() {
    if (!this.editingUser) return;
    const cleanRole = this.getCleanRole(this.editingUser.role);
    if (cleanRole === 'RENEWER' && this.editAssignmentMode === 'customer') {
      this.loadEditCustomersForBranch(true);
    } else if (cleanRole === 'RM') {
      this.loadEditRmNamesForBranch(true);
    }
  }

  setEditAssignmentMode(mode: 'product' | 'customer') {
    this.editAssignmentMode = mode;
    if (mode === 'customer') {
      this.loadEditCustomersForBranch(true);
    }
  }

  get editAllCustomersSelected(): boolean {
    return this.editAvailableCustomers.length > 0 && this.editSelectedCustomers.length === this.editAvailableCustomers.length;
  }

  get editFilteredCustomers(): string[] {
    if (!this.editCustomerSearchTerm.trim()) return this.editAvailableCustomers;
    const q = this.editCustomerSearchTerm.toLowerCase().trim();
    return this.editAvailableCustomers.filter(c => c.toLowerCase().includes(q));
  }

  toggleEditCustomer(cust: string, event: any) {
    if (event.target.checked) {
      if (!this.editSelectedCustomers.includes(cust)) this.editSelectedCustomers.push(cust);
    } else {
      this.editSelectedCustomers = this.editSelectedCustomers.filter(c => c !== cust);
    }
  }

  toggleEditAllCustomers(event: any) {
    if (event.target.checked) {
      this.editSelectedCustomers = [...this.editAvailableCustomers];
    } else {
      this.editSelectedCustomers = [];
    }
  }

  loadEditCustomersForBranch(preserveSelected: boolean) {
    if (this.editSelectedBranches.length === 0) {
      this.editAvailableCustomers = preserveSelected ? [...this.editSelectedCustomers] : [];
      return;
    }
    this.editLoadingCustomers = true;
    const joined = this.editSelectedBranches.join(',');
    this.apiService.getCustomersByBranch(joined).subscribe({
      next: (customers) => {
        const list = customers || [];
        if (preserveSelected) {
          this.editSelectedCustomers.forEach(c => {
            if (!list.includes(c)) list.unshift(c);
          });
        }
        this.editAvailableCustomers = list;
        this.editLoadingCustomers = false;
      },
      error: () => {
        this.editAvailableCustomers = preserveSelected ? [...this.editSelectedCustomers] : [];
        this.editLoadingCustomers = false;
      }
    });
  }

  get editAllPremiumRangesSelected(): boolean {
    return this.availablePremiumRanges.length > 0 && this.editSelectedPremiumRanges.length === this.availablePremiumRanges.length;
  }

  toggleEditPremiumRange(range: string, event: any) {
    if (event.target.checked) {
      if (!this.editSelectedPremiumRanges.includes(range)) this.editSelectedPremiumRanges.push(range);
    } else {
      this.editSelectedPremiumRanges = this.editSelectedPremiumRanges.filter(r => r !== range);
    }
  }

  toggleEditAllPremiumRanges(event: any) {
    if (event.target.checked) {
      this.editSelectedPremiumRanges = [...this.availablePremiumRanges];
    } else {
      this.editSelectedPremiumRanges = [];
    }
  }

  get editAllRmsSelected(): boolean {
    return this.editAvailableRms.length > 0 && this.editSelectedRms.length === this.editAvailableRms.length;
  }

  get editFilteredRms(): string[] {
    if (!this.editRmSearchTerm.trim()) return this.editAvailableRms;
    const q = this.editRmSearchTerm.toLowerCase().trim();
    return this.editAvailableRms.filter(r => r.toLowerCase().includes(q));
  }

  toggleEditRm(rm: string, event: any) {
    if (event.target.checked) {
      if (!this.editSelectedRms.includes(rm)) this.editSelectedRms.push(rm);
    } else {
      this.editSelectedRms = this.editSelectedRms.filter(r => r !== rm);
    }
  }

  toggleEditAllRms(event: any) {
    if (event.target.checked) {
      this.editSelectedRms = [...this.editAvailableRms];
    } else {
      this.editSelectedRms = [];
    }
  }

  loadEditRmNamesForBranch(preserveSelected: boolean) {
    if (this.editSelectedBranches.length === 0) {
      this.editAvailableRms = preserveSelected ? [...this.editSelectedRms] : [];
      return;
    }
    this.editLoadingRms = true;
    const joined = this.editSelectedBranches.join(',');
    this.apiService.getRmNames(joined).subscribe({
      next: (names) => {
        const list = names || [];
        if (preserveSelected) {
          this.editSelectedRms.forEach(r => {
            if (!list.includes(r)) list.unshift(r);
          });
        }
        this.editAvailableRms = list;
        this.editLoadingRms = false;
      },
      error: () => {
        this.editAvailableRms = preserveSelected ? [...this.editSelectedRms] : [];
        this.editLoadingRms = false;
      }
    });
  }

  get editAllPospsSelected(): boolean {
    return this.availablePospNames.length > 0 && this.editSelectedPosps.length === this.availablePospNames.length;
  }

  get editFilteredPosps(): string[] {
    if (!this.editPospSearchTerm.trim()) return this.availablePospNames;
    const q = this.editPospSearchTerm.toLowerCase().trim();
    return this.availablePospNames.filter(p => p.toLowerCase().includes(q));
  }

  toggleEditPosp(posp: string, event: any) {
    if (event.target.checked) {
      if (!this.editSelectedPosps.includes(posp)) this.editSelectedPosps.push(posp);
    } else {
      this.editSelectedPosps = this.editSelectedPosps.filter(p => p !== posp);
    }
  }

  toggleEditAllPosps(event: any) {
    if (event.target.checked) {
      this.editSelectedPosps = [...this.availablePospNames];
    } else {
      this.editSelectedPosps = [];
    }
  }

  get editAllProductTypesSelected(): boolean {
    return this.editSelectedProductTypes.length === this.availableProductTypes.length;
  }

  toggleEditProductType(type: string, event: any) {
    if (event.target.checked) {
      if (!this.editSelectedProductTypes.includes(type)) this.editSelectedProductTypes.push(type);
    } else {
      this.editSelectedProductTypes = this.editSelectedProductTypes.filter(t => t !== type);
    }
  }

  toggleEditAllProductTypes(event: any) {
    if (event.target.checked) {
      this.editSelectedProductTypes = [...this.availableProductTypes];
    } else {
      this.editSelectedProductTypes = [];
    }
  }

  openEditUser(user: any) {
    this.editingUser = user;
    this.editEmail = user.email || '';
    const cleanRole = this.getCleanRole(user.role);

    if (user.assignedBranch && user.assignedBranch.trim() && user.assignedBranch.trim() !== 'null') {
      this.editSelectedBranches = user.assignedBranch.split(',').map((s: string) => s.trim()).filter((s: string) => s.length > 0);
    } else {
      this.editSelectedBranches = [...this.availableBranches];
    }

    if (user.assignedProductType && user.assignedProductType.trim() && user.assignedProductType.trim() !== 'null') {
      this.editSelectedProductTypes = user.assignedProductType.split(',').map((s: string) => s.trim()).filter((s: string) => s.length > 0);
    } else {
      this.editSelectedProductTypes = [...this.availableProductTypes];
    }

    if (user.assignedCustomers && user.assignedCustomers.trim() && user.assignedCustomers.trim() !== 'null') {
      this.editAssignmentMode = 'customer';
      this.editSelectedCustomers = user.assignedCustomers.split(',').map((s: string) => s.trim()).filter((s: string) => s.length > 0);
    } else {
      this.editAssignmentMode = 'product';
      this.editSelectedCustomers = [];
    }

    if (user.assignedPremiumRange && user.assignedPremiumRange.trim() && user.assignedPremiumRange.trim() !== 'null') {
      this.editSelectedPremiumRanges = this.availablePremiumRanges.filter(r => user.assignedPremiumRange.includes(r));
    } else {
      this.editSelectedPremiumRanges = [...this.availablePremiumRanges];
    }

    if (user.assignedRm && user.assignedRm.trim() && user.assignedRm.trim() !== 'null') {
      this.editSelectedRms = user.assignedRm.split(',').map((s: string) => s.trim()).filter((s: string) => s.length > 0);
    } else {
      this.editSelectedRms = [];
    }

    if (user.assignedPosp && user.assignedPosp.trim() && user.assignedPosp.trim() !== 'null') {
      this.editSelectedPosps = user.assignedPosp.split(',').map((s: string) => s.trim()).filter((s: string) => s.length > 0);
    } else {
      this.editSelectedPosps = [];
    }

    this.editProductTypeSearchTerm = '';
    this.editCustomerSearchTerm = '';
    this.editRmSearchTerm = '';
    this.editPospSearchTerm = '';
    this.editNewPassword = '';
    this.editConfirmPassword = '';
    this.showEditPassword = false;
    this.showEditConfirmPassword = false;
    this.editSaving = false;

    if (cleanRole === 'RENEWER' && this.editAssignmentMode === 'customer') {
      this.loadEditCustomersForBranch(true);
    } else if (cleanRole === 'RM') {
      this.loadEditRmNamesForBranch(true);
    }
  }

  cancelEditUser() {
    this.editingUser = null;
    this.editNewPassword = '';
    this.editConfirmPassword = '';
    this.showEditPassword = false;
    this.showEditConfirmPassword = false;
  }

  saveEditUser() {
    if (!this.editingUser) return;
    const trimmedEmail = (this.editEmail || '').trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      this.notificationService.showErrorModal('Please enter a valid email address.');
      return;
    }
    const newPwd = (this.editNewPassword || '').trim();
    const confirmPwd = (this.editConfirmPassword || '').trim();
    if (newPwd || confirmPwd) {
      if (newPwd !== confirmPwd) {
        this.notificationService.showErrorModal('New Password and Confirm New Password do not match.');
        return;
      }
      if (newPwd.length < 4) {
        this.notificationService.showErrorModal('New Password must be at least 4 characters long.');
        return;
      }
    }
    this.editSaving = true;
    const cleanRole = this.getCleanRole(this.editingUser.role);
    const payload: any = {
      email: trimmedEmail
    };
    if (['RENEWER', 'SERVICING', 'MIS', 'RM', 'CLAIMS_MANAGER', 'UNDERWRITING_MANAGER'].includes(cleanRole)) {
      payload.assignedBranch = this.editAllBranchesSelected ? '' : this.editSelectedBranches.join(',');
    }
    if (cleanRole === 'RENEWER') {
      payload.assignedPremiumRange = (this.editAllPremiumRangesSelected || this.editSelectedPremiumRanges.length === 0)
        ? ''
        : this.editSelectedPremiumRanges.join(',');
      if (this.editAssignmentMode === 'product') {
        payload.assignedProductType = this.editAllProductTypesSelected ? '' : this.editSelectedProductTypes.join(',');
        payload.assignedCustomers = '';
      } else {
        payload.assignedCustomers = this.editAllCustomersSelected ? '' : this.editSelectedCustomers.join(',');
        payload.assignedProductType = '';
      }
    } else if (['CLAIMS_MANAGER', 'UNDERWRITING_MANAGER'].includes(cleanRole)) {
      payload.assignedProductType = this.editAllProductTypesSelected ? '' : this.editSelectedProductTypes.join(',');
    } else if (cleanRole === 'RM') {
      payload.assignedRm = this.editAllRmsSelected ? '' : this.editSelectedRms.join(',');
    } else if (cleanRole === 'POSP') {
      payload.assignedPosp = this.editAllPospsSelected ? '' : this.editSelectedPosps.join(',');
    }
    if (newPwd.length >= 4) {
      payload.password = newPwd;
    }
    this.authService.updateUser(this.editingUser.id, payload).subscribe({
      next: () => {
        this.notificationService.showSuccessToast('User updated successfully!');
        if (this.editingUser) {
          this.editingUser.email = trimmedEmail || null;
          if (payload.assignedBranch !== undefined) this.editingUser.assignedBranch = payload.assignedBranch;
          if (payload.assignedProductType !== undefined) this.editingUser.assignedProductType = payload.assignedProductType;
          if (payload.assignedCustomers !== undefined) this.editingUser.assignedCustomers = payload.assignedCustomers;
          if (payload.assignedPremiumRange !== undefined) this.editingUser.assignedPremiumRange = payload.assignedPremiumRange;
          if (payload.assignedRm !== undefined) this.editingUser.assignedRm = payload.assignedRm;
          if (payload.assignedPosp !== undefined) this.editingUser.assignedPosp = payload.assignedPosp;
        }
        this.editingUser = null;
        this.editSaving = false;
        this.loadUsers();
      },
      error: (err: any) => {
        console.error('Error updating user:', err);
        this.notificationService.showErrorModal('Failed to update user.');
        this.editSaving = false;
      }
    });
  }

  loadUsers() {
    this.loadingUsers = true;
    this.authService.getUsers().subscribe({
      next: (data) => {
        this.users = data;
        this.loadingUsers = false;
      },
      error: (err) => {
        console.error('Error fetching users:', err);
        this.loadingUsers = false;
      }
    });
  }

  closeUserList() {
    this.showUserList = false;
  }

  createUser() {
    this.loading = true;
    this.message = '';

    if (this.newUser.password !== this.confirmPassword) {
      this.message = 'Passwords do not match!';
      this.success = false;
      this.loading = false;
      return;
    }

    if (this.newUser.password.length < 4) {
      this.message = 'Password must be at least 4 characters long.';
      this.success = false;
      this.loading = false;
      return;
    }

    const trimmedEmail = (this.newUser.email || '').trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      this.message = 'Please enter a valid email address.';
      this.success = false;
      this.loading = false;
      return;
    }
    this.newUser.email = trimmedEmail;

    this.newUser.assignedBranch = this.allBranchesSelected ? '' : this.selectedBranches.join(',');

    if (this.newUser.role === 'RENEWER') {
      this.newUser.assignedPremiumRange = this.selectedPremiumRanges.join(',');
      if (this.assignmentMode === 'product') {
        this.newUser.assignedProductType = this.allProductTypesSelected ? '' : this.selectedProductTypes.join(',');
        this.newUser.assignedCustomers = '';
      } else {
        this.newUser.assignedCustomers = this.selectedCustomers.join(',');
        this.newUser.assignedProductType = '';
      }
    } else if (this.newUser.role === 'CLAIMS_MANAGER' || this.newUser.role === 'UNDERWRITING_MANAGER') {
      this.newUser.assignedProductType = this.allProductTypesSelected ? '' : this.selectedProductTypes.join(',');
      this.newUser.assignedPremiumRange = '';
      this.newUser.assignedCustomers = '';
      this.newUser.assignedRm = '';
      this.newUser.assignedPosp = '';
    } else if (this.newUser.role === 'POSP') {
      this.newUser.assignedPosp = this.selectedPosps.join(',');
      this.newUser.assignedRm = '';
      this.newUser.assignedProductType = '';
      this.newUser.assignedPremiumRange = '';
      this.newUser.assignedCustomers = '';
    } else if (this.newUser.role === 'RM') {
      this.newUser.assignedRm = this.selectedRms.join(',');
      this.newUser.assignedProductType = '';
      this.newUser.assignedPremiumRange = '';
      this.newUser.assignedCustomers = '';
    } else {
      this.newUser.assignedProductType = '';
      this.newUser.assignedPremiumRange = '';
      this.newUser.assignedCustomers = '';
    }

    this.authService.createUser(this.newUser).subscribe({
      next: () => {
        this.message = 'User created successfully!';
        this.success = true;
        this.newUser = { 
          username: '', email: '', password: '', role: 'RENEWER',
          assignedBranch: '', assignedProductType: '', assignedPremiumRange: '', assignedCustomers: '', assignedRm: '', assignedPosp: ''
        };
        this.confirmPassword = '';
        this.selectedBranches = [];
        this.selectedProductTypes = [];
        this.selectedPremiumRanges = [];
        this.selectedCustomers = [];
        this.selectedRms = [];
        this.selectedPosps = [];
        this.rmSearchTerm = '';
        this.assignmentMode = 'product';
        this.loading = false;
        this.loadUsers();
      },
      error: (err) => {
        console.error('Error creating user:', err);
        const errMsg = err?.error?.message || err?.error?.error || err?.message;
        if (errMsg && typeof errMsg === 'string' && errMsg.toLowerCase().includes('already exists')) {
          this.message = 'Username is already taken. Please choose a different username.';
        } else if (errMsg && typeof errMsg === 'string') {
          this.message = `Failed to create user: ${errMsg}`;
        } else {
          this.message = 'Failed to create user. Please check all fields and try again.';
        }
        this.success = false;
        this.loading = false;
      }
    });
  }

  getRoleBadgeClass(role: string): string {
    if (!role) return 'bg-secondary';
    if (role.includes('ADMIN')) return 'bg-primary';
    if (role.includes('MIS')) return 'bg-info text-dark';
    if (role.includes('SERVICING')) return 'bg-warning text-dark';
    if (role.includes('RENEWER')) return 'bg-info';
    if (role.includes('CLAIMS')) return 'bg-danger';
    if (role.includes('SALES')) return 'bg-success';
    if (role.includes('UNDERWRITING')) return 'bg-dark';
    return 'bg-secondary';
  }

  getRoleDisplay(role: string): string {
    if (!role) return '-';
    return role.replace('ROLE_', '');
  }

  async toggleUserStatus(user: any) {
    const action = user.active ? 'deactivate' : 'activate';
    if (await this.notificationService.confirmAction(`Are you sure you want to ${action} user ${user.username}?`)) {
      this.authService.deleteUser(user.id).subscribe({
        next: () => {
          this.openUserList(); // Refresh list
        },
        error: (err) => {
          console.error('Error toggling user status:', err);
          this.notificationService.showErrorModal('Failed to update user status.');
        }
      });
    }
  }

  userToDelete: any = null;

  hardDeleteUser(user: any) {
    this.userToDelete = user;
  }

  cancelDeleteUser() {
    this.userToDelete = null;
  }

  confirmDeleteUser() {
    if (!this.userToDelete) return;
    
    this.authService.hardDeleteUser(this.userToDelete.id).subscribe({
      next: () => {
        this.openUserList(); // Refresh list
        this.userToDelete = null;
      },
      error: (err) => {
        console.error('Error deleting user:', err);
        this.notificationService.showErrorModal('Failed to delete user.');
        this.userToDelete = null;
      }
    });
  }
}

