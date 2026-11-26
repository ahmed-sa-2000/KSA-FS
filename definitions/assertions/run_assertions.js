// Ensures these tables are not empty
// MerchantDB
// assertions.assertNotEmpty("int_dealers");
// assertions.assertNotEmpty("int_dealersstores");
// assertions.assertNotEmpty("int_users");
assertions.assertNotEmpty("ext_roles");
assertions.assertNotEmpty("int_merchantroles");
assertions.assertNotEmpty("LookupDealers");
assertions.assertNotEmpty("DimDealersStores");
assertions.assertNotEmpty("DimMerchantUsers");

// LoansDB 
// assertions.assertNotEmpty("int_installmentdetails");
// assertions.assertNotEmpty("int_installmentitems");
// assertions.assertNotEmpty("int_deposits");
// assertions.assertNotEmpty("int_installments");
assertions.assertNotEmpty("ext_installmentsstatuslookups");
assertions.assertNotEmpty("ext_installmentssourceslookups");
assertions.assertNotEmpty("ext_installmentsdetailsstatuslookups");
assertions.assertNotEmpty("ext_installmentitemsstatuslookups");
assertions.assertNotEmpty("ext_depositsstatuslookups");
assertions.assertNotEmpty("ext_depositstypeslookups");
assertions.assertNotEmpty("ext_requeststatuses");
assertions.assertNotEmpty("ext_purchaseordersourcelookups");
assertions.assertNotEmpty("ext_purchaseorderstatuslookups");
assertions.assertNotEmpty("ext_paymentmethodlookups")
assertions.assertNotEmpty("LookupInstallmentStatus");
assertions.assertNotEmpty("LookupInstallmentSources");
assertions.assertNotEmpty("LookupDepositsStatus");
assertions.assertNotEmpty("LookupDepositsTypes");
assertions.assertNotEmpty("LookupInstallmentDetailsStatus");
assertions.assertNotEmpty("LookupInstallmentItemStatus");
assertions.assertNotEmpty("LookupPaymentMethod");
assertions.assertNotEmpty("FactInstallmentDetails");





// PromotionDB
// assertions.assertNotEmpty("int_promotions");
// assertions.assertNotEmpty("int_promomerchants");
assertions.assertNotEmpty("ext_promotiontypeconfigs");
assertions.assertNotEmpty("ext_promotiontypes");
assertions.assertNotEmpty("ext_promostagelookups");
assertions.assertNotEmpty("ext_promotionstypeslookups");
assertions.assertNotEmpty("DimPromotionTypes");
assertions.assertNotEmpty("LookupPromoStage");
assertions.assertNotEmpty("LookupPromotionTypeConfig");


// OnboardingDB
assertions.assertNotEmpty("ext_questiontype");
assertions.assertNotEmpty("ext_questioncategory");
assertions.assertNotEmpty("ext_question");
assertions.assertNotEmpty("ext_answeroption");
assertions.assertNotEmpty("ext_CustomerAddresses");
assertions.assertNotEmpty("ext_natheerstatuslookups");
assertions.assertNotEmpty("ext_customerstatuslookups");
assertions.assertNotEmpty("ext_nafathstatuslookups");
assertions.assertNotEmpty("ext_applicationstatuslookups");
assertions.assertNotEmpty("ext_accountstatuslookups");
assertions.assertNotEmpty("LookupQuestionCategory");
assertions.assertNotEmpty("LookupQuestionType");

assertions.assertNotEmpty("LookupCustomerAddresses");
assertions.assertNotEmpty("LookupApplicationStatus");
assertions.assertNotEmpty("LookupAccountStatus");
assertions.assertNotEmpty("LookupNatheerStatus");
assertions.assertNotEmpty("LookupCustomerStatus");

assertions.assertLookupsNotNull({
  model: "DimQuestion",
  source: "ext_question",
  sourceKey: "id",
  checks: [
    { fkColumn: "questiontypeid",     lookup: "LookupQuestionType",     lookupKey: "id",
      lookupColumn: ["type_name"] },        // ← several columns from the same lookup
    { fkColumn: "questioncategoryid", lookup: "LookupQuestionCategory", lookupKey: "id",
      lookupColumn: "category_name" },                           // ← one column still works
  ],
});
